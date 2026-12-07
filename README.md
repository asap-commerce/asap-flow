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
- Só o admin cria contas (`admin_create_member`). Cadastro público é recusado pelo banco.
- Todas as tabelas têm RLS via `is_active_member()`. Desativar um usuário corta o acesso na hora.
- Elementos do quadro só são gravados pela função `upsert_elements`, que aceita apenas versões mais novas.
- Canais de tempo real são privados (`board:{id}`) e exigem membro ativo.

## Como o admin gerencia pessoas
1. No app, menu **Usuários** → nome + e-mail → **Adicionar pessoa**. O app gera uma senha temporária e uma mensagem pronta para enviar.
2. No primeiro acesso a pessoa cria a própria senha.
3. **Nova senha** gera outra senha temporária (substitui "esqueci minha senha"). **Ativo/Desativado** corta o acesso na hora.

Cadastro público é bloqueado no banco (trigger `handle_new_user` recusa usuário sem `invited_at`).

## Backup
`.github/workflows/backup.yml` roda todo dia às 03:00 e guarda o dump por 90 dias (aba Actions → artefatos).
Precisa do secret `SUPABASE_DB_URL` no GitHub (Supabase → Connect → Session pooler). Também evita que o projeto gratuito pause por inatividade.

## Banco
Migrações em `supabase/migrations/`.
