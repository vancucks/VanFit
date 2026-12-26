# VanFit — app baixável (Expo + Supabase)

Versão em **Expo (React Native + TypeScript)** do VanFit, idêntica em telas e
funções à versão que você testou aqui: apresentação em 3 passos com as suas
imagens, criar conta/entrar, dados iniciais, medidas corporais (com "Pular por
enquanto"), home com dias de ofensiva (só dias com treino; 2 treinos no mesmo
dia contam 1) e categorias de treino, engrenagem de **Configurações** ao lado
do nome, registro de treinos com cargas e repetições por série, **cardio só
em minutos**, **Repetir treino** (copia um registro já feito e deixa ajustar
cargas/repetições antes de salvar), bloqueio do dia (cada grupo só registra
1 vez por dia e desbloqueia no dia seguinte; editar para corrigir continua
possível), refeições com faixa de 5 datas animada, **Total do dia em cima**
das abas café da manhã/almoço/janta com **gasto calórico estimado e meta
de kcal** (TMB de Mifflin-St Jeor × atividade pelos dias de treino da
semana; objetivo perder peso/manter/ganhar massa nas Configurações; o
treino do dia soma na meta), **Gasto até o momento** acumulado na tela
principal, cardio fora da lista de exercícios (só em minutos), alimentos pela primeira letra (valores
TACO + alimentos próprios) e **"Concluir e bloquear refeição"** (trava a
refeição do dia mostrando o que você comeu), peso semanal, medidas mensais e
relatório mensal com botão **"Gerar PDF do relatório"**.

O backend é o **Supabase** (auth por email/senha + tabelas com Row Level
Security: cada conta só enxerga os próprios dados), igual você fez no VanBus.

> Sem configurar o Supabase, o app roda em **modo local de teste** (conta e
> dados salvos só no aparelho), para você abrir no Expo Go de imediato.
> Para você e seu amigo usarem de verdade, cada um com a própria conta,
> siga os passos abaixo.

## Passo 1 — Criar o projeto no Supabase (só você faz)

1. Entre em https://supabase.com e crie um projeto novo chamado **VanFit**
   (plano gratuito serve). Guarde a senha do banco que ele pedir.
2. No menu do projeto, abra **SQL Editor → New query**.
3. Abra o arquivo `supabase/schema.sql` deste projeto, copie **tudo**,
   cole no SQL Editor e clique em **Run**. Isso cria as tabelas
   (profiles, medidas, pesagens, treinos/exercícios/séries, refeições,
   refeições bloqueadas e alimentos próprios) já com a segurança por usuário.

> **Já tinha rodado o schema antes?** Rode o `supabase/schema.sql` atualizado
> de novo, do mesmo jeito (SQL Editor → colar tudo → **Run**). Ele não apaga
> nada: só adiciona o que falta para as novidades funcionarem no Supabase —
> cardio em minutos, nome/observações do treino, a tabela de refeições
> bloqueadas, a regra de 1 grupo de treino por dia e a coluna de objetivo
> (perder/manter/ganhar, padrão manter) no perfil. Sem rodar essa
> atualização, salvar treino/cardio, bloquear refeição e salvar o objetivo
> nas Configurações dá erro no app
> conectado ao Supabase (no modo local de teste funciona sem isso).
4. (Opcional, facilita o teste) Em **Authentication → Sign In / Providers →
   Email**, desative **"Confirm email"** para a conta entrar direto após o
   cadastro, sem precisar confirmar pelo email.

## Passo 2 — Ligar o app ao Supabase (só você faz)

1. No Supabase, abra **Project Settings → API** e copie:
   - **Project URL**
   - **anon public key**
2. Neste projeto, copie o arquivo `.env.example` para um arquivo chamado
   **`.env`** e cole os dois valores:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=cole-aqui-a-anon-public-key
   ```

   A anon key é pública por design (a segurança vem do RLS). Nunca coloque a
   **service_role key** no app.

## Passo 3 — Testar no celular (Expo Go)

Mantenha o seu arquivo `.env` (ele não vem no zip) e rode:

```bash
npm install --legacy-peer-deps
npx expo start --tunnel ngrok
```

Escaneie o QR code com o app **Expo Go** no Android. Crie sua conta e teste
o fluxo completo.

## Passo 4 — Gerar o APK para baixar (EAS Build, na sua conta Expo)

```bash
npm install -g eas-cli
eas login            # sua conta Expo (a mesma do VanBus)
eas init             # vincula este projeto à sua conta (uma vez só)
eas build --platform android --profile preview
```

O perfil `preview` gera um **APK instalável**: no fim, o EAS mostra um link
para baixar e instalar no seu celular e no do seu amigo (é preciso permitir
"instalar apps de fontes desconhecidas" no Android).

> Importante: as variáveis `EXPO_PUBLIC_SUPABASE_URL` e
> `EXPO_PUBLIC_SUPABASE_ANON_KEY` precisam estar no `.env` na hora do build
> (ou cadastradas como variáveis de ambiente no EAS), senão o APK sai em
> modo local de teste.

Para a loja (Google Play), use o perfil de produção, que gera o AAB:

```bash
eas build --platform android --profile production
```

## Estrutura

- `src/app/` — rotas do Expo Router (entrada do app)
- `src/VanFitApp.tsx` — todas as telas do VanFit
- `src/lib/supabase.ts` — cliente Supabase (lê o `.env`)
- `src/lib/store.ts` — conta e dados (Supabase ou modo local)
- `src/lib/catalog.ts` — catálogo de alimentos (TACO) e categorias
- `src/lib/calories.ts` — gasto calórico, meta de kcal e gasto do treino
- `src/lib/report.ts` — relatório mensal e geração do PDF
- `supabase/schema.sql` — tabelas + RLS para colar no SQL Editor
- `eas.json` — perfis de build (preview = APK, production = loja)

## Comandos úteis

```bash
npm run typecheck       # conferir o TypeScript
npm run export:android  # gerar o bundle Android localmente (teste)
```
