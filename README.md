# Hebraico passo a passo (ivritapp)

Aplicativo para aprender hebraico em português: jornada de lições, alfabeto e vogais, revisão espaçada, exercícios, diálogos, plano de estudo e áudio. Funciona como app instalável (PWA) e abre offline depois da primeira visita.

O servidor é em **Python (Flask)**. A interface roda no navegador, em HTML, CSS e JavaScript dentro de `static/`. O progresso fica salvo no aparelho e, se a pessoa entrar com Google, também na conta.

## Rodar no computador

```bash
python -m venv .venv
source .venv/bin/activate        # no Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py                    # abre em http://localhost:8000
```

## Testes

```bash
pytest
```

Os testes conferem que a página abre, que todos os arquivos usados existem, que o manifesto e os ícones estão corretos e que o service worker é servido na raiz.

## Publicar no Cloudflare (com banco e conta Google)

O app roda como um **Cloudflare Worker** que serve a pasta `static/` e a API em `/api/*`, com banco **D1** (SQLite).

1. Conecte o repositório no Cloudflare (Workers & Pages). O comando de deploy é `npx wrangler deploy`.
2. **Banco de dados:** o `wrangler.jsonc` já declara o D1 `ivritapp-db`. O deploy cria o banco sozinho e o Worker cria as tabelas no primeiro uso (referência em `worker/schema.sql`).
3. **Entrar com Google:**
   1. No [Google Cloud Console](https://console.cloud.google.com/apis/credentials), crie uma credencial **ID do cliente OAuth** do tipo **Aplicativo da Web**.
   2. Em **Origens JavaScript autorizadas**, adicione o endereço do site (por exemplo `https://ivritapp.cibs.workers.dev` e o seu domínio próprio).
   3. Copie o ID do cliente (termina em `.apps.googleusercontent.com`) e cole em `GOOGLE_CLIENT_ID` no `wrangler.jsonc`, ou em Settings > Variables do Worker.
4. **Segredo da sessão:** em Settings > Variables and Secrets do Worker, crie o segredo `SESSION_SECRET` com um texto longo e aleatório (por exemplo, o resultado de `openssl rand -base64 48`).

Enquanto `GOOGLE_CLIENT_ID` e `SESSION_SECRET` não estiverem configurados, o app funciona normalmente, só sem o botão de conta. O progresso fica no aparelho.

5. **Lembrete diário (opcional):** rode `node scripts/vapid.mjs`. Cole a chave pública em `VAPID_PUBLIC_KEY` no `wrangler.jsonc`, troque o e-mail em `VAPID_SUBJECT` e crie o segredo `VAPID_PRIVATE_KEY` com a chave privada. O cron de hora em hora já está configurado.

### Como funciona a conta

- O botão do Google devolve um token; o Worker confere assinatura, emissor, destinatário e validade, e **cria a conta no primeiro acesso**.
- A sessão é um cookie assinado, `HttpOnly`, válido por 30 dias.
- O progresso de cada perfil é salvo na conta automaticamente. Se dois aparelhos divergirem, vale o mais recente.
- Em Perfil > Conta Google é possível sair ou excluir a conta e todos os dados salvos na nuvem.

### Lembrete diário

Em Perfil > Lembrete diário a pessoa escolhe o horário e ativa a notificação (precisa estar logada). De hora em hora o Worker avisa quem está no horário escolhido e **ainda não estudou naquele dia**. O toque no aviso abre a sessão de 5 minutos. No iPhone, o app precisa estar instalado na tela inicial.

### Testar a API localmente

```bash
npm install
npm test             # lógica de aprendizado (fila, modos, frases, estatísticas)
npm run test:e2e     # sobe o Worker local com um "Google" e um serviço de push falsos e roda 31 verificações
```

Para rodar o site com a API no computador: `npx wrangler dev` (use `--var GOOGLE_CLIENT_ID:... --var SESSION_SECRET:...`).

## Servidor Flask (opcional)

O `app.py` serve só o app estático, sem conta nem banco. Serve para rodar em qualquer hospedagem Python (`Procfile` e `Dockerfile` incluídos).

## Como o aprendizado funciona

- **Revisão com modos:** no modo Automático a carta fica mais difícil conforme você a domina: hebraico → português, depois frase com lacuna ou só áudio, depois português → hebraico e montar a palavra com letras. Também dá para fixar um modo.
- **Fila intercalada:** a revisão mistura cartas difíceis, estáveis e novas, em vez de agrupar por tipo.
- **Frases:** a resposta mostra uma frase com a palavra quando ela aparece nos diálogos ou leituras do app. A pessoa também pode escrever a própria frase.
- **Sessão de 5 minutos:** até 8 cartas misturadas e até 2 palavras novas, na aba Hoje.
- **Seu domínio:** na aba Baralho: dominadas, em estudo e novas, acertos da semana, próxima meta e as palavras que mais travam, com treino direto.

## Estrutura

```
worker/index.js          API: login Google, sessão e progresso (Cloudflare Worker + D1)
worker/schema.sql        tabelas do banco (referência)
worker/test/e2e.mjs      teste de ponta a ponta da API
wrangler.jsonc           configuração do Cloudflare
app.py                   servidor Flask opcional (só arquivos estáticos)
static/index.html        página do aplicativo (esta pasta é a que vai para a hospedagem)
static/css/base.css      variáveis, tipografia, layout e componentes (camada mais fraca; declara a ordem das camadas)
static/css/noite.css     camada "noite dourada"
static/css/cartoes.css   camada de cartões e caixas
static/css/marrom.css    camada da paleta marrom, dourado e branco
static/css/tatil.css     camada "relevo tátil" (botões grossos)
static/css/ajustes.css   última camada: espaçamentos, hierarquia do cartão, feedback de acerto/erro, menu de ajustes, economia de bateria
static/js/ajustes.js     menu único de ajustes e pausa do fundo com bateria baixa
tests/visual/            snapshot.py e compare.py: capturam telas (desktop e 390px) e estilos calculados para provar que mexer no CSS não mudou nada sem querer
static/js/app1.js        lógica principal do app
static/js/app2-5.js      efeitos, áudio e instalação
static/js/account.js     botão Entrar com Google e sincronização do progresso
static/js/learn/         aprendizado, um assunto por arquivo (objeto global LRN):
  core.js                utilidades (hebraico sem pontos, embaralhar)
  queue.js               fila de revisão intercalada (difíceis, estáveis e novas)
  modes.js               modos da carta: hebraico, português, áudio, montar, frase
  sentences.js           frases para as palavras, tiradas dos diálogos e leituras
  stats.js               números do painel de domínio
  review.js              tela de Revisão (usa os arquivos acima)
  quick.js               sessão de 5 minutos
  progress.js            painel "Seu domínio" na aba Baralho
  reminders.js           lembrete diário (notificação)
static/css/learn.css     estilos do aprendizado (camada própria)

O CSS usa `@layer`: cada arquivo é uma camada e a ordem declarada em `base.css` decide quem vence. Não use mais `html:root:root` nem `!important` para ganhar de outra regra; coloque a regra na camada certa (mudanças novas vão em `ajustes.css`).
worker/push.js           envio do lembrete (Web Push com VAPID)
scripts/vapid.mjs        gera as chaves do lembrete
tests/js/                testes da lógica de aprendizado
static/js/pwa.js         registra o service worker
static/sw.js             cache offline
static/manifest.webmanifest, static/icons/   dados e ícones do app instalável
tests/                   testes automáticos
```

## Áudio

O áudio usa a voz em hebraico do próprio aparelho (Web Speech API). Se o aparelho não tiver a voz instalada, ela pode ser adicionada nas configurações de voz do sistema.
