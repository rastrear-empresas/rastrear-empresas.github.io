# Rastrear Empresas sem Site (GitHub Pages)

Site estático 100% gratuito para encontrar empresas que podem precisar de presença digital.

URL desejada (GitHub Pages): **https://rastrear-empresas.github.io/**

## O que o site faz (2 modos)

### 1) Busca ao vivo (grátis) — OpenStreetMap/Overpass
- Usa a geolocalização do navegador (com permissão do usuário) para buscar estabelecimentos em um raio de **10 / 25 / 50 / 100 km** (padrão 25 km).
- Consulta a **Overpass API** (OpenStreetMap), sem chave e sem cartão.
- Mostra estabelecimentos com `name` que **NÃO possuem** as tags `website` nem `contact:website` no OSM.
- Permite filtrar por categorias lógicas (oficina, saúde/dentista, veterinária, salão/beleza, advocacia/contabilidade/imobiliária, academia, escola/curso, assistência técnica, hotel etc.).
- Por padrão, categorias de baixa prioridade para site ficam desmarcadas: **padaria, mercearia/mercado, açougue** (o usuário pode marcar).
- Ao clicar no card, abre modal com detalhes: categoria, distância, endereço, telefone, horário, "como funciona" (descrição factual baseada nas tags), coordenadas, link OSM e link Google Maps por coordenadas.
- Campos ausentes aparecem como **"Não informado"**. Nada é inventado.

### 2) Catálogo verificado (manual)
- Lista **18 empresas reais** conferidas manualmente no **Google Maps em 20/12/2026**.
- Critério: ficha **sem botão "Site"** no Google Maps no momento da conferência.
- Filtro por cidade/categoria e busca por nome.
- Modal com detalhes (campos não coletados = "Não informado").
- Links das fichas do Google Maps incluídos.

## Limitações (importante)
- **Não é prova absoluta** de que a empresa não tenha site: indica ausência de site conforme a fonte consultada (OSM ou Google Maps na data da verificação).
- OSM é colaborativo: pode faltar empresa, ter dados desatualizados ou incompletos.
- A Overpass API é pública/compartilhada: pode ficar lenta ou dar timeout; reduza raio/categorias/limite se acontecer.
- O catálogo verificado é um recorte manual (18 registros) e a verificação é de 20/12/2026.
- Confirme os dados antes de qualquer contato/comercialização.



## Robô automático (novo)

Além das duas abas manuais/ao vivo, o projeto agora tem um **robô automático** que consulta o OpenStreetMap (Overpass API) e gera a lista de empresas sem site.

- **Script:** `scripts/atualizar-empresas-sem-site.mjs` (Node.js 20, sem dependências externas, usa `fetch` nativo).
- **Saída:** `data/empresas-sem-site-osm.json` (carregado pela aba "Robô automático" do site).
- **Cidades cobertas:** Itaquaquecetuba, Suzano, Poá, Ferraz de Vasconcelos, Arujá, Santa Isabel, Mogi das Cruzes, Guararema, Biritiba Mirim, Salesópolis.
- **Critério:** elementos OSM com `name` e **sem** `website` e **sem** `contact:website`.
- **Categorias focadas:** oficina/autopeças, clínica/saúde/médico/odonto/fisio, veterinária/pet shop, salão/beleza/barbearia/estética, advocacia/contabilidade/imobiliária/consultoria, academia/esportes, escola/curso/autoescola, assistência técnica/eletrônicos/celular/informática, hotel/pousada, restaurante/café/eventos (quando fizer sentido). **Excluídas por padrão:** padaria, mercado/supermercado, açougue, hortifruti, conveniência.
- **Como funciona tecnicamente:** consulta Overpass por cidade (bounding box fixa aproximada, documentada no script), em requisições sequenciais com delay/timeout/retry e User-Agent identificável; deduplica por ID OSM; trata erro por cidade sem abortar tudo; salva JSON com metadados (`geradoEm`, fonte, critério, observação, cidades, total, avisos).

### Como rodar manualmente

**No GitHub Actions (recomendado):**
1. Abra o repositório no GitHub.
2. Vá em **Actions** → workflow **"Atualizar empresas sem site (OSM)"**.
3. Clique em **Run workflow** (branch `main`).
4. Se houver mudança no JSON, o workflow faz commit/push automaticamente.

Também roda automaticamente por agendamento: **segundas e quintas, 08:15 UTC** (05:15 BRT) — veja o cron no workflow.

**Localmente (teste):**
```bash
# teste limitado (recomendado para validar rápido)
node scripts/atualizar-empresas-sem-site.mjs --cidades=Itaquaquecetuba,Poá

# execução completa (todas as 10 cidades)
node scripts/atualizar-empresas-sem-site.mjs
```
Opcional: variável `LIMIT_CITIES="Itaquaquecetuba,Poá"`.

### Limites honestos do robô

- **Não é IA mágica e não é "IA fixa dentro do site"**: é uma automação agendada (GitHub Actions) que consulta uma fonte de dados e atualiza um JSON.
- **Sem Google / sem scraping**: usa apenas OpenStreetMap/Overpass (fonte grátis).
- **"Sem site" não é prova absoluta**: significa apenas que não existe tag `website`/`contact:website` no OSM no momento da coleta. A empresa pode ter site/redes não cadastrados.
- **OSM é incompleto/desatualizável**: podem faltar empresas, telefones, endereços ou horários; pode haver dados antigos.
- **Cobertura geográfica aproximada**: as cidades usam bounding boxes fixas aproximadas (simples/auditáveis), podendo incluir bordas vizinhas ou deixar áreas rurais extremas de fora.
- **Overpass é serviço público compartilhado**: pode falhar, ficar lento ou limitar requisições; o script usa delay/timeout/retry e registra avisos por cidade.
- Confirme os dados antes de qualquer contato/comercialização.
## Como publicar para obter `https://rastrear-empresas.github.io/`

> **Atenção:** isso exige uma conta/organização no GitHub com o nome `rastrear-empresas` e ação autenticada. Este projeto NÃO foi publicado automaticamente.

### Opção A — Organização (recomendado, bate com a URL desejada)
1. Crie uma organização no GitHub com o nome exato: `rastrear-empresas`.
   - Página de criação: https://github.com/organizations/plan (escolha o plano gratuito)
2. Dentro dessa organização, crie um repositório público com o nome exato: `rastrear-empresas.github.io`.
3. Envie estes arquivos para a branch `main` (raiz do repositório).
4. Ative o GitHub Pages: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `/ (root)`**.
5. Aguarde a publicação. A URL ficará: `https://rastrear-empresas.github.io/`.

### Opção B — Conta de usuário
Se você criar uma conta de usuário chamada `rastrear-empresas` (em vez de organização), o passo a passo é o mesmo: repo `rastrear-empresas.github.io` na conta `rastrear-empresas`.

## Comandos git (exemplo)
Execute na pasta deste projeto (`rastrear-empresas-site`):

```bash
git init
git add .
git commit -m "Publica site Rastrear Empresas sem Site"
git branch -M main
git remote add origin https://github.com/rastrear-empresas/rastrear-empresas.github.io.git
git push -u origin main
```

Se o repositório já existir remoto, ajuste o `remote` conforme necessário.

## Estrutura
- `index.html` — site completo (HTML + CSS + JS inline), com as duas abas/modos.
- `.nojekyll` — desativa o processamento Jekyll no GitHub Pages.
- `README.md` — este arquivo.

## Privacidade
A geolocalização é usada apenas no navegador quando você clica em "Usar minha localização". O projeto não tem backend próprio; as consultas ao vivo vão diretamente para a Overpass API (OSM).

## Fontes
- OpenStreetMap: https://www.openstreetmap.org/ (ODbL)
- Overpass API: https://overpass-api.de/
- Catálogo verificado: conferência manual no Google Maps em 20/12/2026 (18 registros, sem botão "Site").
