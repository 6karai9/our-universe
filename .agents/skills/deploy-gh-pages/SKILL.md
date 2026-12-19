---
name: deploy-gh-pages
description: >-
  Use when verifying, committing, or deploying Our Universe updates to the live
  GitHub Pages repository (6karai9/our-universe).
---

# Deploy Our Universe to GitHub Pages

## Steps

1. **Verify Production Build Locally**
   ```powershell
   npm.cmd run build
   ```
   Ensure `dist/index.html` uses relative `./assets/...` paths, `dist/images/memories/` does NOT exist (raw photos stripped), and every photo in `public/images/memories/` has a corresponding encrypted `.bin` chunk in `dist/assets/vault/`.

2. **Commit Locally (Sandboxed)**
   ```powershell
   $env:Path = "C:\Program Files\Git\cmd;" + $env:Path
   git status
   git add .
   git commit -m "<concise description>"
   ```

3. **Push & Watch GitHub Actions Deploy (`BypassSandbox: true`)**
   ```powershell
   $env:Path = "C:\Program Files\Git\cmd;C:\Program Files\GitHub CLI;" + $env:Path
   git push origin main
   Start-Sleep -Seconds 3
   $runId = gh run list -R 6karai9/our-universe -L 1 --json databaseId --jq ".[0].databaseId"
   gh run watch $runId -R 6karai9/our-universe --exit-status
   ```

4. **Verify Live URL**
   - Live site: `https://6karai9.github.io/our-universe/`
   - Workflow config: [.github/workflows/deploy.yml](../../../.github/workflows/deploy.yml)
