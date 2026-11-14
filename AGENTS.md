# AGENTS.md

## What this is

uap-analyzer is an MCP server (Python, FastMCP over HTTP) that analyzes UAP / Department of War release material: videos, PDFs and photos. It moves heavy work (frame extraction, vision-model inference, OCR, full-text search, audio transcription, object detection) into a container so agent conversations do not spend context on raw media. All inference uses a local Ollama daemon plus local CPU models. Current version is 0.4.3 (`pyproject.toml`). `site/` is a small Astro marketing and docs site. License: AGPL-3.0-or-later. Public repo.

## Layout

- `src/uap_analyzer/server.py`: builds the FastMCP server and registers every tool with `@mcp.tool()`.
- `src/uap_analyzer/config.py`: config from environment variables; resolves paths and refuses anything outside `UAP_DATA_DIR`.
- `src/uap_analyzer/corpus.py`: SQLite-backed file index and cache.
- `src/uap_analyzer/tools/`: one module per area (`video`, `pdf`, `image`, `flir`, `audio`, `detect`), shared helpers in `_common.py`, Ollama wrapper in `ollama_client.py`.
- `src/uap_analyzer/prompts/`: canned prompts.
- `tests/test_smoke.py`: smoke tests (imports, corpus scan).
- `scripts/`: manual smoke scripts that run against a real corpus.
- `reports/`: written findings on specific clips and documents.
- `deploy/`: deploy runbook and scripts for the homelab host.
- `site/`: Astro site, plus `site/k8s/` manifest that serves it.
- `.tribunal/`: review plans and reports (audit trail). `.clawpatch/`: state of a code-review tool.

## Commands

From `README.md` and `pyproject.toml`. Not run here: the dev dependencies (pytest, ruff, mypy) are not installed on this machine. A syntax parse of `src/` passed.

- Install: `uv venv && source .venv/bin/activate && uv pip install -e ".[dev]"`. Without a GPU, install CPU `torch torchvision` from `https://download.pytorch.org/whl/cpu` first (see the comment in `pyproject.toml`).
- Config: `cp .env.example .env`, then set `UAP_DATA_DIR` to a local corpus folder.
- Run: `python -m uap_analyzer` (MCP endpoint at `/mcp`, health at `/healthz`, port from `UAP_PORT`, default 3260).
- Test: `pytest tests/`
- Lint: `ruff check .` (config in `pyproject.toml`). Type check: `mypy src` (installed by `[dev]`, not verified).
- Container: `docker compose up -d --build` (only on the deploy host, by the owner).
- Site: `cd site && npm install && npm run build` (or `npm run dev`).

## Deploy

The server runs as a Docker container on a homelab host, next to Ollama, with host networking and the corpus bind-mounted at `/srv/uap-data`. `deploy/README.md` is the runbook and `deploy/` also holds the bootstrap and redeploy scripts (the redeploy rsync excludes keep `.env` on the host). The site is an nginx pod on the homelab cluster. An agent does not deploy: any change to a running system is a reviewed script that the owner runs.

## Rules for agents

- Ask before large changes. Explain the problem and the proposed fix first. Keep diffs small.
- Tools return text or structured JSON, never raw image, video or PDF bytes. The one exception: `extract_frame` includes a base64 JPEG unless called with `return_base64=False`.
- Paths in tool arguments are relative to `UAP_DATA_DIR`. Resolve them with `Config.resolve_corpus_path`, which refuses anything outside that root. Keep that check.
- Each tool call updates the SQLite cache, and identical calls return cached results. If a new input changes the output (model, prompt, options), it must be part of the cache key (use `hash_key` in `tools/_common.py`).
- Vision and text model calls go through `tools/ollama_client.py`. Never call Ollama over HTTP from a tool handler.
- Write only inside `UAP_CACHE_DIR`. The server is read-only against the corpus: no tool may change source files.
- No cloud APIs. All inference stays local.
- Bound every numeric argument (the server has a `_bounded` helper; NaN and out-of-range values were real review findings).
- To add a tool: implement it as a plain async function in `src/uap_analyzer/tools/<area>.py`, register it in `build_server()` in `server.py` with `@mcp.tool()`, add a smoke test in `tests/test_smoke.py`, and add a row to the tool table in `README.md`.
- Vision model choice matters: `qwen2.5vl:7b` is the default because `llama3.2-vision` gave false negatives and looped (see `reports/dod_111720765_target_lock.md`). Keep model names on the allowed lists in `tools/_common.py` (`VALID_VISION_MODELS`).
- Run `pytest` and `ruff check .` before saying a change is done. Say plainly what was not run.
- Do not change `deploy/`, `Dockerfile`, `docker-compose.yml` or `site/k8s/` unless that is the task.
- Never delete this repository or rewrite published history.
- Commit messages: short, imperative, say what changed.

## Do not commit or publish

- `.env` (deploy-host secrets and paths), keys, tokens, passwords. Secrets live in a password manager and are read at run time.
- Corpus media, frames, caches or SQLite files (`.cache/`, `frames/`, `*.db`, `*.sqlite` are ignored).
- This repo is public. Do not add new internal hostnames, IP addresses, machine usernames, home paths or personal details. Describe infrastructure generically ("the homelab host", "the local Ollama daemon").
