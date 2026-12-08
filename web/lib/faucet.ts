/**
 * Klien faucet (TSK-M54). Aplikasi ini (`zevrigo-explorer-testnet`) terkunci ke testnet saja (dipisah 1 Des 2026),
 * jadi `status.network` dari node yang dilayaninya akan selalu `testnet` — tapi `addressHrpForNetwork` tetap
 * generik untuk semua jaringan (Bagian 8 `spesifikasi-format-v0.1.md`) karena ini fungsi validasi murni berbasis
 * HRP, bukan keputusan arsitektur yang perlu dikunci.
 *
 * Halaman faucet memanggil layanan faucet di origin lain, URL-nya diberikan pemanggil (`faucetUrl`, dari
 * `status.faucet_url`, dihitung server dari `--faucet-origin` saat jalan, TSK-M72c -- BUKAN konstanta beku saat
 * build, supaya origin faucet tetap benar jika dikonfigurasi ulang). Program explorer mengizinkannya
 * lewat `--faucet-origin` (kebijakan keamanan konten `connect-src`), dan layanan faucet hanya memberi kepala CORS
 * untuk origin explorer. Permintaan dikirim tanpa kuki dan tanpa referrer. Alamat diperiksa di sini (bech32m jenis 0)
 * agar salah ketik langsung terlihat, dengan HRP sesuai `network` faucet yang sedang dipanggil; layanan faucet tetap
 * memeriksanya sendiri.
 */
import type { ApiFailure, ApiResult, FetchImpl } from './api';
import { USE_MOCK } from './config';
import type { DictionaryKey } from './i18n';

export type FaucetStatus = {
  network: string;
  address: string;
  amount: string;
  amount_zvrg: string;
  balance: string;
  balance_zvrg: string;
  daily_limit: number;
  remaining_today: number;
  synced: boolean;
  ready: boolean;
  resets_at_utc: string;
  /** Kiriman paling banyak per pengunjung dalam jendela 24 jam (TSK-M72). */
  visitor_limit?: number;
  /** Panjang jendela batas alamat dan pengunjung, detik (TSK-M72: 86400). */
  claim_window_seconds?: number;
};

export type FaucetPayout = {
  txid: string;
  address: string;
  amount: string;
  amount_zvrg: string;
  fee: string;
};

/** Kode galat bila `faucetUrl` kosong (node dijalankan tanpa `--faucet-origin`, TSK-M72c). */
export const FAUCET_UNAVAILABLE = 'faucet_unavailable';

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32M_CONST = 0x2bc830a3;

/** HRP alamat per jaringan (Bagian 8 `spesifikasi-format-v0.1.md`, DEC-11). */
const HRP_BY_NETWORK: Record<string, string> = {
  regtest: 'rzvrg',
  testnet: 'tzvrg',
  mainnet: 'zvrg',
};

/** HRP alamat untuk `network` (nilai field `network` dari API, misalnya `status.network`), atau `undefined` bila jaringan tidak dikenal. */
export function addressHrpForNetwork(network: string): string | undefined {
  return HRP_BY_NETWORK[network];
}

/** Alamat dirapikan: spasi di tepi dibuang, huruf kecil. */
export function normalizeAddress(raw: string): string {
  return (raw ?? '').trim().toLowerCase();
}

function polymod(values: number[]): number {
  const generator = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let check = 1;
  for (const value of values) {
    const top = check >>> 25;
    check = ((check & 0x1ffffff) << 5) ^ value;
    for (let i = 0; i < 5; i += 1) {
      if ((top >>> i) & 1) {
        check ^= generator[i];
      }
    }
  }
  return check >>> 0;
}

/**
 * `true` untuk alamat jenis 0 (`<hrp>1q…`) jaringan `network` dengan checksum bech32m yang benar. `network` biasanya
 * `status.network` dari API faucet/node yang sedang dipanggil — HRP yang diperiksa ikut jaringan itu, bukan tetap
 * regtest, supaya alamat testnet (`tzvrg1…`) atau mainnet (`zvrg1…`) tidak salah ditolak sebagai "tidak sah".
 */
export function isValidFaucetAddress(raw: string, network: string): boolean {
  const hrp = addressHrpForNetwork(network);
  if (!hrp) {
    return false;
  }
  const address = normalizeAddress(raw);
  // `<hrp>1` + versi `q` (jenis 0) + 52 karakter payload + 6 karakter checksum.
  const shape = new RegExp(`^${hrp}1q[${BECH32_CHARSET}]{58}$`);
  if (!shape.test(address)) {
    return false;
  }
  const data = [...address.slice(hrp.length + 1)].map((char) =>
    BECH32_CHARSET.indexOf(char)
  );
  const hrpBytes = [...hrp].map((char) => char.charCodeAt(0));
  const expanded = [...hrpBytes.map((code) => code >> 5), 0, ...hrpBytes.map((code) => code & 31)];
  return polymod([...expanded, ...data]) === BECH32M_CONST;
}

/** Teks untuk kode galat faucet (atau kegagalan jaringan). */
export function faucetErrorKey(failure: ApiFailure): DictionaryKey {
  if (failure.kind !== 'http') {
    return 'faucetErrUnavailable';
  }
  switch (failure.error) {
    case 'bad_address':
      return 'faucetErrBadAddress';
    case 'own_address':
      return 'faucetErrOwnAddress';
    case 'visitor_limit':
      return 'faucetErrVisitorLimit';
    case 'address_limit':
      return 'faucetErrAddressLimit';
    case 'daily_limit':
      return 'faucetErrDailyLimit';
    case 'empty':
      return 'faucetErrEmpty';
    case 'busy':
      return 'faucetErrBusy';
    case 'rate_limited':
      return 'faucetErrRateLimited';
    default:
      return 'faucetErrUnavailable';
  }
}

/**
 * `faucetUrl` adalah `status.faucet_url` dari `/api/v1/status` — `null` bila node dijalankan tanpa `--faucet-origin`
 * (TSK-M72c). Tidak pernah konstanta modul: URL harus ikut jaringan node yang sedang dilayani, bukan beku saat build.
 */
async function faucetRequest<T>(
  faucetUrl: string | null,
  init: RequestInit,
  fetchFn: FetchImpl
): Promise<ApiResult<T>> {
  if (!faucetUrl) {
    return { ok: false, failure: { kind: 'http', status: 0, error: FAUCET_UNAVAILABLE } };
  }
  try {
    const response = await fetchFn(faucetUrl, {
      ...init,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      return {
        ok: false,
        failure: { kind: 'format', message: `Invalid JSON response (HTTP ${response.status})` },
      };
    }
    const body =
      typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null;
    if (!response.ok) {
      const error = body && typeof body.error === 'string' ? body.error : `http_${response.status}`;
      return { ok: false, failure: { kind: 'http', status: response.status, error } };
    }
    if (!body) {
      return { ok: false, failure: { kind: 'format', message: 'Expected JSON object payload' } };
    }
    return { ok: true, data: body as T };
  } catch (err) {
    return {
      ok: false,
      failure: {
        kind: 'network',
        message: err instanceof Error ? err.message : 'Network request failed',
      },
    };
  }
}

const MOCK_STATUS: FaucetStatus = {
  network: 'testnet',
  address: 'tzvrg1qlycg5qvjtrp3qjf5f7zl382j9x6nrjz9sdhenvyxq8c3808qxmusgxrxjr',
  amount: '100000000000000000000',
  amount_zvrg: '100',
  balance: '9899999999999999999811',
  balance_zvrg: '9899.999999999999999811',
  daily_limit: 100,
  remaining_today: 99,
  synced: true,
  ready: true,
  resets_at_utc: '00:00',
  visitor_limit: 5,
  claim_window_seconds: 86400,
};

/** Keadaan faucet (`GET`). `faucetUrl` biasanya `status.faucet_url` dari `/api/v1/status` (lihat [`faucetRequest`]). */
export async function fetchFaucetStatus(
  faucetUrl: string | null,
  fetchFn?: FetchImpl
): Promise<ApiResult<FaucetStatus>> {
  if (USE_MOCK && !fetchFn) {
    return { ok: true, data: MOCK_STATUS };
  }
  return faucetRequest<FaucetStatus>(
    faucetUrl,
    { method: 'GET', headers: { Accept: 'application/json' } },
    fetchFn ?? fetch
  );
}

/** Meminta koin demo ke `address` (`POST`). Alamat dikirim dalam bentuk rapi ([`normalizeAddress`]). */
export async function requestFaucet(
  faucetUrl: string | null,
  address: string,
  fetchFn?: FetchImpl
): Promise<ApiResult<FaucetPayout>> {
  const normalized = normalizeAddress(address);
  if (USE_MOCK && !fetchFn) {
    return {
      ok: true,
      data: {
        txid: '40fc2741fc633373f55519885c5febf89d55c779041eab8a1888abcd3a4ca35d',
        address: normalized,
        amount: MOCK_STATUS.amount,
        amount_zvrg: MOCK_STATUS.amount_zvrg,
        fee: '189',
      },
    };
  }
  return faucetRequest<FaucetPayout>(
    faucetUrl,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: normalized }),
    },
    fetchFn ?? fetch
  );
}
