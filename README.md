# Rastrear Empresas sem Site (GitHub Pages)

Site estático protegido por chave para encontrar empresas que podem precisar de presença digital.

URL: **https://rastrear-empresas.github.io/**

## O que o site faz (2 modos)

### 1) Busca ao vivo — MazyOS (Google Maps)
- Aba com a ferramenta **MazyOS Scraper** embutida (iframe): busca empresas no **Google Maps** por nicho e bairro/cidade (ex.: `dentista em Batel, Curitiba`), com mapa, painel de leads e planilha pronta para Excel.
- O MazyOS é um projeto de código aberto (licença MIT), fork do `gosom/google-maps-scraper`: https://github.com/vagnermazzeo/mazyos-scraper
- Neste site, o MazyOS roda **no computador do responsável** (Windows) e é exposto por um túnel HTTPS gratuito do Cloudflare (`*.trycloudflare.com`). O endereço público atual fica em `mazyos.json`.
- Por depender desse computador ligado, a aba pode ficar indisponível em alguns momentos (o site avisa e oferece "Tentar novamente").
- A coleta automática do Google Maps pode ser bloqueada pelo Google (captcha) e contraria os termos de uso do Google; use com moderação.
- O mapa e a busca de bairro da ferramenta usam OpenStreetMap/Nominatim (tiles e geocodificação públicos).

### 2) Catálogo verificado (manual)
- Catálogo de **100.001 empresas** verificadas/rechecadas entre 28/12/2026 e 31/12/2026 (Google Maps, Bing Maps e busca web por empresa), em 5.569 municípios de 26 estados e DF.
- Critério: sem site próprio na fonte consultada no momento da verificação.
- Filtros por cidade, categoria, porte e busca por nome; modal com detalhes, endereço, telefone, horário e link da fonte.
- Campos não coletados/confirmados aparecem como **"Não informado"**.

## Limitações (importante)
- **Não é prova absoluta** de que a empresa não tenha site: indica ausência de site conforme a fonte consultada na data.
- Confirme os dados antes de qualquer contato/comercialização.
- O Google Maps pode bloquear coletas automatizadas (captcha); o MazyOS depende do computador do responsável estar ligado.

## Proteção e estrutura
- `index.html` — casca pública (tela de chave). O app fica cifrado em `data/app.enc.json` (AES-256-GCM).
- `admin/` — painel de administração de chaves (`/admin/`), protegido por login Firebase Auth.
- `mazyos.json` — endereço HTTPS atual do MazyOS (túnel). É lido pela casca ao desbloquear e injetado no app.
- `firestore.rules`, `firebase.json`, `.firebaserc` — configuração do Firebase/Firestore (projeto `rastrear-empresas-sem-si-7cb23`).
- `data/` — `app.enc.json`, `admin-config.json` (gerados pelo build protegido).
- `.nojekyll` — desativa o processamento Jekyll no GitHub Pages.

## Manutenção local (fora do site)
- `.opencode/site-protegido/source-app.html` — fonte do app (editar aqui e rodar `node .opencode/site-protegido/build.mjs`).
- `.opencode/site-protegido/shell.html` — fonte da casca pública.
- `.opencode/mazyos-integracao/` — MazyOS compilado para Windows, proxy local, túnel e scripts de apoio.
  - Iniciar tudo: `.opencode/mazyos-integracao/local/Iniciar MazyOS (site).cmd`
  - Endereço do túnel: `.opencode/mazyos-integracao/local/tunnel-url.txt`
  - Ao iniciar, o script tenta publicar o endereço novo em `mazyos.json` no GitHub.

## Privacidade
O site é estático e não envia dados a servidor próprio. A busca ao vivo roda na ferramenta MazyOS embutida (hospedada pelo responsável), que consulta o Google Maps e serviços públicos do OpenStreetMap (tiles/Nominatim).

## Fontes
- MazyOS Scraper: https://github.com/vagnermazzeo/mazyos-scraper (MIT; fork de https://github.com/gosom/google-maps-scraper)
- Catálogo verificado: conferência/rechecagem manual e web em 28–31/12/2026.
