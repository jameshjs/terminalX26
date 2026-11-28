# terminalX26 (VoiceForge)

## Start of every session: pull first

Six people push to `main`, so before doing anything else in a session, run:

```bash
git pull
```

- Do this before reading code, answering questions about the repo, or making changes, so you work on the latest version.
- If the pull fails (uncommitted local changes, a merge conflict, or no network), stop and tell the user what happened. Don't stash, reset, or discard anything to make it succeed.
- Briefly mention what came in (new commits and who made them), or that it was already up to date.

## Deployment

Every push to `main` auto-deploys to Render (https://voiceforge-9c8j.onrender.com) in under a minute, so don't push broken work to `main`.
