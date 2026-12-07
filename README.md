# ASAP Visual Workspace

Quadro colaborativo interno da Asap.commerce (post-its, formas, conectores, tempo real). Acesso só por convite.

## Stack (100% gratuita)
- Next.js 16 + React 19 + Tailwind 4, hospedado na Vercel (Hobby)
- Supabase (projeto `acongtzwxdeybfmfbxzq`, exclusivo deste app): Auth, Postgres com RLS, Realtime
- Excalidraw 0.18 (licença MIT) como motor do quadro

## Variáveis de ambiente (Vercel)
| Nome | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://acongtzwxdeybfmfbxzq.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave *publishable* do Supabase (pública, protegida por RLS) |

A chave `service_role` **nunca** é usada pelo app.

## Segurança
- Usuário novo só fica ativo se veio de convite (`auth.users.invited_at`). Cadastro público fica desligado no Supabase.
- Todas as tabelas têm RLS via `is_active_member()`. Desativar um usuário corta o acesso na hora.
- Elementos do quadro só são gravados pela função `upsert_elements`, que aceita apenas versões mais novas.
- Canais de tempo real são privados (`board:{id}`) e exigem membro ativo.

## Como o admin gerencia pessoas
1. Supabase → Authentication → Users → **Add user → Send invitation**.
2. A pessoa clica no link do e-mail, cria a senha e entra.
3. No app, menu **Usuários**: ativar/desativar e dar/tirar admin.

## Backup
`.github/workflows/backup.yml` roda todo dia às 03:00 e guarda o dump por 90 dias (aba Actions → artefatos).
Precisa do secret `SUPABASE_DB_URL` no GitHub (Supabase → Connect → Session pooler). Também evita que o projeto gratuito pause por inatividade.

## Banco
Migrações em `supabase/migrations/`.
