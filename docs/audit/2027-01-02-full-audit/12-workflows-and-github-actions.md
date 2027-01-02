# 12 Workflows and GitHub Actions

Repository: `lapheezy/LeluV1.1`, remote size 7,767,100 KB (~7.4 GiB), `delete_branch_on_merge: false`, merge/rebase/squash allowed.
Default branch before this pass: `claude/open-session-rbwmdw` (1 commit ahead, 2,100 behind main).

## Workflows (7 files)
| File | Purpose | Verdict |
|---|---|---|
| `android-apk.yml` | Android APK build | present; not run in this pass |
| `ci.yml` | CI | present; not run in this pass |
| `contabo-provider-env.yml` | provider keys to Contabo VPS | present; not run |
| `contabo-voice-https.yml` | voice HTTPS on Contabo | present; not run |
| `deploy-pages.yml` | Pages deploy | present; not run |
| `forge.yml` | forge pipeline | present; not run |
| `full-proof.yml` | 9-job proof matrix (WebKit shards 1-5, desktop 1-2, speed-before, speed-and-crash) | **last run 53232407471 on 7fc97b7f failed** |

## Last full-proof run (id 53232407471, 2027-01-02 01:55, commit 7fc97b7f)
- Failed: `webkit-1`, `webkit-3`, `webkit-4`, `webkit-5`, `speed-and-crash`.
- Succeeded: `webkit-2`, `speed-before`.
- Cancelled: `desktop-1`, `desktop-2`.
- Cause: not read in this pass (no job log/artifact tool available); workflow was not re-dispatched.

## Verdict
- **Used:** `full-proof.yml` is the exhaustive phone-button/speed/crash proof.
- **Broken/unverified:** last run failed 5 jobs and was not re-run; other 6 workflows not triggered in this pass. Open item.
- No push triggered CI on the audit branch until this commit.
