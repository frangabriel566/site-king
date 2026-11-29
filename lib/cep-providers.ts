// CEP lookup with several public providers, tried in order until one answers.
// Used both in the browser (shopper's own IP — ViaCEP rarely blocks it) and in
// the server action (Cloudflare Worker IP — ViaCEP sometimes refuses or times
// out from datacenter IPs, which is what broke the checkout).

export type CepAddress = {
  street: string;
  district: string;
  city: string;
  state: string;
};

export type CepLookup =
  | { status: "found"; address: CepAddress }
  | { status: "not_found" }
  | { status: "unavailable" };

type Provider = {
  url: (digits: string) => string;
  // Returns the address, `null` when the provider says the CEP doesn't exist,
  // or throws when the provider itself failed (so the next one is tried).
  parse: (res: Response) => Promise<CepAddress | null>;
};

const providers: Provider[] = [
  {
    url: (d) => `https://viacep.com.br/ws/${d}/json/`,
    parse: async (res) => {
      if (res.status === 400) return null;
      if (!res.ok) throw new Error(`viacep ${res.status}`);
      const data = (await res.json()) as {
        erro?: boolean | string;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (data.erro) return null;
      return {
        street: data.logradouro ?? "",
        district: data.bairro ?? "",
        city: data.localidade ?? "",
        state: data.uf ?? "",
      };
    },
  },
  {
    url: (d) => `https://brasilapi.com.br/api/cep/v1/${d}`,
    parse: async (res) => {
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`brasilapi ${res.status}`);
      const data = (await res.json()) as {
        street?: string;
        neighborhood?: string;
        city?: string;
        state?: string;
      };
      return {
        street: data.street ?? "",
        district: data.neighborhood ?? "",
        city: data.city ?? "",
        state: data.state ?? "",
      };
    },
  },
  {
    url: (d) => `https://opencep.com/v1/${d}`,
    parse: async (res) => {
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`opencep ${res.status}`);
      const data = (await res.json()) as {
        error?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (data.error) return null;
      return {
        street: data.logradouro ?? "",
        district: data.bairro ?? "",
        city: data.localidade ?? "",
        state: data.uf ?? "",
      };
    },
  },
];

const TIMEOUT_MS = 4000;

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupCep(cep: string): Promise<CepLookup> {
  const digits = cep.replace(/\D/g, "");
  if (digits.length !== 8) return { status: "not_found" };

  let notFoundVotes = 0;
  for (const provider of providers) {
    try {
      const res = await fetchWithTimeout(provider.url(digits));
      const address = await provider.parse(res);
      if (address && (address.city || address.state)) {
        return { status: "found", address };
      }
      notFoundVotes++;
    } catch {
      // Provider down, blocked or timed out — try the next one.
    }
  }

  // Only say "não encontrado" when some provider actually answered that;
  // if every provider failed, it's an outage, not a bad CEP.
  return notFoundVotes > 0 ? { status: "not_found" } : { status: "unavailable" };
}
