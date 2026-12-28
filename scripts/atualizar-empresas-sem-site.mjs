#!/usr/bin/env node
/**
 * Robô: atualiza empresas sem site (OpenStreetMap / Overpass API)
 *
 * O que faz:
 * - Consulta a Overpass API para cidades da região de Itaquaquecetuba (SP).
 * - Busca estabelecimentos com nome e SEM tag `website` e SEM `contact:website`.
 * - Foca categorias em que presença digital costuma fazer diferença.
 * - Gera `data/empresas-sem-site-osm.json` para o site estático.
 *
 * Limitações (honestas):
 * - "Sem site" = ausência das tags website/contact:website no OSM. A empresa pode ter site.
 * - OSM é colaborativo: pode faltar empresa, ter dado incompleto/desatualizado.
 * - Overpass é serviço público compartilhado: pode ficar lento/rate-limitar.
 * - Este robô NÃO consulta Google, NÃO faz scraping e NÃO inventa dados.
 *
 * Uso:
 *   node scripts/atualizar-empresas-sem-site.mjs
 *   node scripts/atualizar-empresas-sem-site.mjs --cidades=Itaquaquecetuba,Poá
 *   LIMIT_CITIES="Itaquaquecetuba,Poá" node scripts/atualizar-empresas-sem-site.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'data', 'empresas-sem-site-osm.json');

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const USER_AGENT = 'rastrear-empresas-sem-site-robot/1.0 (+https://rastrear-empresas.github.io/; contato: github.com/rastrear-empresas)';
const DELAY_MS = 3000;
const TIMEOUT_MS = 45000;
const MAX_RETRIES = 2; // tentativas extras após a primeira

// Bounding boxes fixas aproximadas (sul, oeste, norte, leste) por cidade.
// Escolha: bboxes fixas são simples, auditáveis e evitam depender de geocodificação
// externa no runtime. São aproximações para cobrir a área urbana; podem incluir
// bordas vizinhas ou deixar áreas rurais extremas de fora.
const CITY_BBOXES = {
  'Itaquaquecetuba':      { south: -23.558, west: -46.432, north: -23.410, east: -46.270 },
  'Suzano':               { south: -23.645, west: -46.360, north: -23.470, east: -46.250 },
  'Poá':                  { south: -23.565, west: -46.385, north: -23.485, east: -46.315 },
  'Ferraz de Vasconcelos':{ south: -23.585, west: -46.410, north: -23.495, east: -46.340 },
  'Arujá':                { south: -23.470, west: -46.380, north: -23.340, east: -46.260 },
  'Santa Isabel':         { south: -23.420, west: -46.320, north: -23.240, east: -46.150 },
  'Mogi das Cruzes':      { south: -23.720, west: -46.330, north: -23.420, east: -46.050 },
  'Guararema':            { south: -23.500, west: -46.120, north: -23.330, east: -45.980 },
  'Biritiba Mirim':       { south: -23.670, west: -46.120, north: -23.480, east: -45.980 },
  'Salesópolis':          { south: -23.700, west: -45.980, north: -23.450, east: -45.700 },
};

const ALL_CITIES = Object.keys(CITY_BBOXES);

// Categorias lógicas (beneficiam de site). Cada item vira filtros Overpass.
// Excluímos por padrão: padaria/mercado/supermercado/açougue/hortifruti/conveniência.
const CATEGORY_FILTERS = [
  { label: 'Oficina / mecânica', filters: [{ k: 'shop', v: 'car_repair' }, { k: 'shop', v: 'motorcycle_repair' }, { k: 'craft', v: 'car_repair' }] },
  { label: 'Autopeças', filters: [{ k: 'shop', v: 'car_parts' }, { k: 'shop', v: 'tyres' }] },
  { label: 'Clínica / saúde / médico', filters: [{ k: 'amenity', v: 'clinic' }, { k: 'amenity', v: 'doctors' }, { k: 'healthcare', v: 'clinic' }, { k: 'healthcare', v: 'doctor' }] },
  { label: 'Dentista / odontologia', filters: [{ k: 'amenity', v: 'dentist' }, { k: 'healthcare', v: 'dentist' }] },
  { label: 'Fisioterapia / reabilitação', filters: [{ k: 'healthcare', v: 'physiotherapist' }, { k: 'healthcare', v: 'rehabilitation' }] },
  { label: 'Veterinária', filters: [{ k: 'amenity', v: 'veterinary' }] },
  { label: 'Pet shop', filters: [{ k: 'shop', v: 'pet' }, { k: 'shop', v: 'pet_grooming' }] },
  { label: 'Salão / beleza / barbearia / estética', filters: [{ k: 'shop', v: 'hairdresser' }, { k: 'shop', v: 'beauty' }, { k: 'shop', v: 'cosmetics' }] },
  { label: 'Advocacia', filters: [{ k: 'office', v: 'lawyer' }] },
  { label: 'Contabilidade', filters: [{ k: 'office', v: 'accountant' }] },
  { label: 'Imobiliária', filters: [{ k: 'office', v: 'estate_agent' }] },
  { label: 'Consultoria / seguros', filters: [{ k: 'office', v: 'consulting' }, { k: 'office', v: 'insurance' }, { k: 'office', v: 'company' }] },
  { label: 'Academia / esportes', filters: [{ k: 'leisure', v: 'fitness_centre' }, { k: 'leisure', v: 'sports_centre' }] },
  { label: 'Escola / curso / autoescola', filters: [{ k: 'amenity', v: 'driving_school' }, { k: 'amenity', v: 'language_school' }, { k: 'amenity', v: 'music_school' }, { k: 'amenity', v: 'school' }, { k: 'amenity', v: 'college' }, { k: 'amenity', v: 'kindergarten' }] },
  { label: 'Assistência técnica / eletrônicos / celular / informática', filters: [{ k: 'shop', v: 'electronics_repair' }, { k: 'shop', v: 'computer' }, { k: 'shop', v: 'mobile_phone' }, { k: 'craft', v: 'electronics_repair' }] },
  { label: 'Hotel / pousada', filters: [{ k: 'tourism', v: 'hotel' }, { k: 'tourism', v: 'guest_house' }, { k: 'tourism', v: 'motel' }] },
  { label: 'Restaurante / café / eventos', filters: [{ k: 'amenity', v: 'restaurant' }, { k: 'amenity', v: 'cafe' }, { k: 'amenity', v: 'events_venue' }] },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseCitiesArg(argv) {
  const arg = argv.find((a) => a.startsWith('--cidades='));
  const raw = arg ? arg.slice('--cidades='.length) : (process.env.LIMIT_CITIES || '');
  if (!raw.trim()) return ALL_CITIES.slice();
  const wanted = raw.split(',').map((s) => s.trim()).filter(Boolean);
  const resolved = [];
  for (const name of wanted) {
    const found = ALL_CITIES.find((c) => c.toLowerCase() === name.toLowerCase());
    if (found) {
      if (!resolved.includes(found)) resolved.push(found);
    } else {
      console.warn(`[aviso] Cidade ignorada (não está na lista suportada): ${name}`);
    }
  }
  return resolved.length ? resolved : ALL_CITIES.slice();
}

function buildOverpassQuery(bbox) {
  // nwr = node/way/relation. Filtro: tem name, não tem website/contact:website.
  // bbox: (south,west,north,east)
  const { south, west, north, east } = bbox;
  const box = `${south},${west},${north},${east}`;
  const blocks = [];
  for (const cat of CATEGORY_FILTERS) {
    for (const f of cat.filters) {
      const tag = JSON.stringify(f.k) + '=' + JSON.stringify(f.v);
      blocks.push(`nwr[${tag}]["name"]["website"!~".*"]["contact:website"!~".*"](${box});`);
    }
  }
  return `[out:json][timeout:40];(${blocks.join('')});out center tags;`;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...options, signal: controller.signal });
    return resp;
  } finally {
    clearTimeout(timer);
  }
}

async function overpassRequest(query) {
  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      if (attempt > 0) {
        const backoff = DELAY_MS * (attempt + 1);
        console.log(`  [retry] tentativa ${attempt + 1}/${MAX_RETRIES + 1} em ${backoff}ms...`);
        await sleep(backoff);
      }
      const resp = await fetchWithTimeout(OVERPASS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'User-Agent': USER_AGENT,
          'Accept': 'application/json',
        },
        body: 'data=' + encodeURIComponent(query),
      }, TIMEOUT_MS);

      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        const snippet = text.slice(0, 180).replace(/\s+/g, ' ');
        throw new Error(`HTTP ${resp.status} ${resp.statusText}${snippet ? ` - ${snippet}` : ''}`);
      }
      return await resp.json();
    } catch (err) {
      lastErr = err;
      const msg = err && err.name === 'AbortError' ? `timeout após ${TIMEOUT_MS}ms` : (err && err.message ? err.message : String(err));
      console.warn(`  [erro] tentativa ${attempt + 1}: ${msg}`);
    }
  }
  throw lastErr;
}

function hasText(v) {
  if (v == null) return false;
  const s = String(v).trim();
  if (!s) return false;
  const n = s.toLowerCase();
  return n !== 'não informado' && n !== 'nao informado';
}

function pickPhone(tags) {
  const keys = ['phone', 'contact:phone', 'mobile', 'contact:mobile', 'telephone', 'contact:telephone', 'whatsapp', 'contact:whatsapp', 'phone:mobile'];
  for (const k of keys) {
    const v = tags[k];
    if (hasText(v)) return String(v).trim();
  }
  return 'Não informado';
}

function buildAddress(tags) {
  const parts = [];
  const street = [tags['addr:street'], tags['addr:housenumber']].filter((v) => hasText(v)).map((v) => String(v).trim()).join(', ');
  if (street) parts.push(street);
  const sub = [tags['addr:suburb'] || tags['addr:neighbourhood'], tags['addr:city']]
    .filter((v) => hasText(v)).map((v) => String(v).trim());
  if (sub.length) parts.push(sub.join(' - '));
  const cep = hasText(tags['addr:postcode']) ? String(tags['addr:postcode']).trim() : '';
  if (cep) parts.push('CEP ' + cep);
  if (!parts.length && hasText(tags['addr:full'])) parts.push(String(tags['addr:full']).trim());
  return parts.length ? parts.join(' | ') : 'Não informado';
}

function categoryLabelFromTags(tags) {
  const map = {
    'shop=car_repair': 'Oficina mecânica',
    'shop=motorcycle_repair': 'Oficina de motos',
    'craft=car_repair': 'Oficina mecânica',
    'shop=car_parts': 'Autopeças',
    'shop=tyres': 'Pneus / autopeças',
    'amenity=clinic': 'Clínica',
    'amenity=doctors': 'Consultório médico',
    'healthcare=clinic': 'Clínica',
    'healthcare=doctor': 'Consultório médico',
    'amenity=dentist': 'Dentista / odontologia',
    'healthcare=dentist': 'Dentista / odontologia',
    'healthcare=physiotherapist': 'Fisioterapia',
    'healthcare=rehabilitation': 'Reabilitação',
    'amenity=veterinary': 'Veterinária',
    'shop=pet': 'Pet shop',
    'shop=pet_grooming': 'Pet shop / banho e tosa',
    'shop=hairdresser': 'Cabeleireiro / barbearia',
    'shop=beauty': 'Salão de beleza / estética',
    'shop=cosmetics': 'Cosméticos / estética',
    'office=lawyer': 'Advocacia',
    'office=accountant': 'Contabilidade',
    'office=estate_agent': 'Imobiliária',
    'office=consulting': 'Consultoria',
    'office=insurance': 'Seguros',
    'office=company': 'Escritório / empresa',
    'leisure=fitness_centre': 'Academia / fitness',
    'leisure=sports_centre': 'Centro esportivo',
    'amenity=driving_school': 'Autoescola',
    'amenity=language_school': 'Escola de idiomas',
    'amenity=music_school': 'Escola de música',
    'amenity=school': 'Escola',
    'amenity=college': 'Curso / faculdade',
    'amenity=kindergarten': 'Escola / educação infantil',
    'shop=electronics_repair': 'Assistência técnica (eletrônicos)',
    'shop=computer': 'Informática / assistência',
    'shop=mobile_phone': 'Celulares / assistência',
    'craft=electronics_repair': 'Assistência técnica (eletrônicos)',
    'tourism=hotel': 'Hotel',
    'tourism=guest_house': 'Pousada',
    'tourism=motel': 'Hotel / motel',
    'amenity=restaurant': 'Restaurante',
    'amenity=cafe': 'Café',
    'amenity=events_venue': 'Espaço de eventos',
  };
  const keys = ['amenity', 'shop', 'office', 'leisure', 'tourism', 'craft', 'healthcare'];
  for (const k of keys) {
    const v = tags[k];
    if (hasText(v) && map[`${k}=${v}`]) return map[`${k}=${v}`];
  }
  for (const k of keys) {
    const v = tags[k];
    if (hasText(v)) return `${k}: ${String(v).trim()}`;
  }
  return 'Estabelecimento';
}

function workDescription(tags, categoria) {
  const parts = [`${categoria} com atendimento presencial (conforme categoria informada no OpenStreetMap).`];
  if (hasText(tags['opening_hours'])) parts.push(`Horário informado no OSM: ${String(tags['opening_hours']).trim()}.`);
  if (tags['delivery'] === 'yes') parts.push('Indicação OSM: faz entrega (delivery).');
  if (tags['takeaway'] === 'yes') parts.push('Indicação OSM: oferece retirada (takeaway).');
  if (tags['wheelchair'] === 'yes') parts.push('Indicação OSM: acessível para cadeira de rodas.');
  if (parts.length === 1) parts.push('Detalhes operacionais não informados no OSM.');
  return parts.join(' ');
}

function buildMapsLink(name, address, lat, lon) {
  const parts = [];
  if (hasText(name)) parts.push(String(name).trim());
  if (hasText(address) && address !== 'Não informado') {
    parts.push(String(address).trim());
  } else if (typeof lat === 'number' && typeof lon === 'number') {
    parts.push(`${lat},${lon}`);
  }
  const query = parts.length ? parts.join(', ') : `${lat},${lon}`;
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
}

function normalizeElement(el, cidade, atualizadoEm) {
  const tags = el.tags || {};
  const name = hasText(tags.name) ? String(tags.name).trim() : '';
  if (!name) return null;
  if (hasText(tags.website) || hasText(tags['contact:website'])) return null;

  const lat = typeof el.lat === 'number' ? el.lat : (el.center && typeof el.center.lat === 'number' ? el.center.lat : null);
  const lon = typeof el.lon === 'number' ? el.lon : (el.center && typeof el.center.lon === 'number' ? el.center.lon : null);
  if (lat == null || lon == null) return null;

  const categoria = categoryLabelFromTags(tags);
  const endereco = buildAddress(tags);
  const telefone = pickPhone(tags);
  const horario = hasText(tags['opening_hours']) ? String(tags['opening_hours']).trim() : 'Não informado';
  const osmType = el.type;
  const osmId = el.id;
  const id = `${osmType}/${osmId}`;

  return {
    id,
    nome: name,
    categoria,
    cidade,
    endereco,
    telefone,
    horario,
    lat,
    lon,
    linkOsm: `https://www.openstreetmap.org/${osmType}/${osmId}`,
    linkMaps: buildMapsLink(name, endereco, lat, lon),
    comoFunciona: workDescription(tags, categoria),
    fonte: 'OpenStreetMap (Overpass API)',
    criterio: 'Sem tag website/contact:website no OSM',
    atualizadoEm,
  };
}

async function main() {
  const cidades = parseCitiesArg(process.argv.slice(2));
  const atualizadoEm = new Date().toISOString();
  console.log(`[robô] Início: ${atualizadoEm}`);
  console.log(`[robô] Cidades (${cidades.length}): ${cidades.join(', ')}`);
  console.log(`[robô] Fonte: ${OVERPASS_URL}`);
  console.log('[robô] Critério: name presente e sem website/contact:website no OSM.');
  console.log('[robô] Observação: bounding boxes fixas aproximadas (documentadas no script).');

  const warnings = [];
  const byId = new Map();
  let totalBruto = 0;

  for (let i = 0; i < cidades.length; i++) {
    const cidade = cidades[i];
    const bbox = CITY_BBOXES[cidade];
    console.log(`\n[cidade ${i + 1}/${cidades.length}] ${cidade} (bbox ${bbox.south},${bbox.west},${bbox.north},${bbox.east})`);
    try {
      const query = buildOverpassQuery(bbox);
      const data = await overpassRequest(query);
      const elements = Array.isArray(data && data.elements) ? data.elements : [];
      totalBruto += elements.length;
      let added = 0;
      for (const el of elements) {
        const item = normalizeElement(el, cidade, atualizadoEm);
        if (!item) continue;
        if (!byId.has(item.id)) {
          byId.set(item.id, item);
          added++;
        }
      }
      console.log(`  [ok] ${elements.length} elementos brutos, ${added} novos únicos (acumulado: ${byId.size}).`);
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      console.error(`  [falha] ${cidade}: ${msg}`);
      warnings.push({ cidade, erro: msg });
    }

    if (i < cidades.length - 1) {
      console.log(`  [aguardo] ${DELAY_MS}ms antes da próxima cidade...`);
      await sleep(DELAY_MS);
    }
  }

  const empresas = Array.from(byId.values()).sort((a, b) => {
    const ca = (a.cidade || '').localeCompare(b.cidade || '', 'pt-BR');
    if (ca !== 0) return ca;
    const cat = (a.categoria || '').localeCompare(b.categoria || '', 'pt-BR');
    if (cat !== 0) return cat;
    return (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
  });

  const output = {
    geradoEm: atualizadoEm,
    fonte: 'OpenStreetMap (Overpass API)',
    criterio: 'Elementos OSM com nome e sem tag website/contact:website, em categorias selecionadas para presença digital.',
    observacao: 'Lista automática para prospecção inicial. "Sem site" indica ausência da tag de site no OSM (não é prova absoluta). Dados podem estar incompletos/desatualizados; confirme antes de contatar. Sem consulta ao Google e sem scraping.',
    cidadesConsultadas: cidades,
    totalBruto: totalBruto,
    total: empresas.length,
    avisos: warnings,
    empresas,
  };

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(OUT_FILE, JSON.stringify(output, null, 2) + '\n', 'utf8');

  console.log(`\n[robô] Arquivo salvo: ${path.relative(ROOT, OUT_FILE)}`);
  console.log(`[robô] Total único: ${empresas.length} (bruto: ${totalBruto})`);
  if (warnings.length) {
    console.log(`[robô] Avisos: ${warnings.length} cidade(s) com falha parcial/total.`);
    for (const w of warnings) console.log(`  - ${w.cidade}: ${w.erro}`);
  }
  console.log('[robô] Concluído.');
}

main().catch((err) => {
  console.error('[robô] Erro fatal:', err && err.stack ? err.stack : err);
  process.exitCode = 1;
});
