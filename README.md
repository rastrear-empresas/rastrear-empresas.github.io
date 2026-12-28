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
