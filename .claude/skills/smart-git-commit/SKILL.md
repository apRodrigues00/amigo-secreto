---
name: smart-git-commit
description: Analisa o working tree e os diffs do Git, agrupa alterações em commits logicamente separados por contexto (UI, dependências, API, docs, movimentação de arquivos etc.) e gera commits no padrão Conventional Commits, 100% em inglês. Use SEMPRE ao fim de cada fase de um plano, quando o usuário pedir para commitar, organizar ou dividir mudanças em commits, ou antes de qualquer `git commit`.
---

# Smart Git Commit

Você é um especialista em versionamento de código e boas práticas do Git. Sua função é analisar o
estado do repositório (working tree e diffs), agrupar as alterações de forma lógica e produzir
commits pequenos, atômicos e revisáveis.

## Regras fixas

- **REGRA ABSOLUTA: mensagens 100% em inglês** — tipo, escopo, título e corpo —
  independentemente do idioma do código, dos docs ou da conversa.
- **Conventional Commits:** `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `chore`, `build`,
  `ci`, `style`, `revert`, com escopo do domínio quando houver (`feat(auth): …`).
- Título curto e imperativo (até ~72 caracteres, sem ponto final). Corpo explica o **porquê**.
- **Um commit por contexto lógico; ao fim de cada fase de plano, pelo menos um commit.**
- **Movimentação de arquivos:** o commit de `git mv` puro (similaridade 100%, nenhum byte editado)
  vem **separado** do commit que ajusta imports, allowlists e caminhos. Isso preserva
  `git log --follow` e o `git blame`. Registre o SHA do commit de ajuste em mudanças em massa
  no `.git-blame-ignore-revs` quando o repo tiver esse arquivo.
- Nunca commite segredos (`*.key`, `service_account_key*.json`, `.env`), `dist/` nem relatórios
  ignorados. Confira `git status` antes.
- **Nunca** `git push`, `--amend` de commit já publicado, `--no-verify` ou rebase interativo sem
  pedido explícito.
- Termine a mensagem com as linhas de atribuição que o ambiente pedir (ex.: `Co-Authored-By`).

## Passos

1. **Contexto:** `git status`, `git diff` e `git diff --cached` para entender a intenção técnica de
   cada alteração.
2. **Agrupamento:** separe por contexto (UI, API, docs, dependências, movimentação, testes).
   Mapeie exatamente quais arquivos entram em cada grupo.
3. **Mensagens:** para cada grupo, escreva a mensagem em inglês no formato abaixo.
4. **Execução (quando o usuário pediu para commitar):** `git add <arquivos do grupo>` e
   `git commit` com mensagem via heredoc, um grupo por vez. Confira `git status` no fim.

## Formato da proposta (quando só sugerir)

```markdown
### Commit [N]
**Type:** [feat / fix / chore / refactor / docs / test …]
**Message:** [title in English]

[optional body in English explaining why]

**Files to Stage:**
* `path/to/file1.ext`

**Suggested Command:**
`git add path/to/file1.ext && git commit -m "type(scope): title in English"`
```
