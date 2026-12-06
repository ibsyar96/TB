# EZTajwid production recovery point

Recorded before the book corpus release on 7 December 2026 (Asia/Kuala_Lumpur).

- Vercel project: `dalil-tajwid-bot` (`prj_xtV7OCdMUhXicxl2PpnZhPDDAjtc`).
- Production deployment to restore: `dpl_2r2mZXQ5AHkDJXiZqqFpqLzXBQ7F` (READY and a rollback candidate when recorded).
- Git commit behind it: `7314148797d59d48f15ddb55f4c16f3614c4d8fa`.
- Recovery branch: `backup/eztajwid-before-ilmu-2026-12-07` in `ibsyar96/TB` at that commit.

If the new production deployment misbehaves, use Vercel's **Rollback** action on the project and select the deployment ID above. Verify `/api/health` and a private Telegram reply afterward. The old commit and backup branch also allow the exact earlier source to be redeployed if Vercel no longer offers the rollback candidate. Do not reset another project's production branch.

The deployed book corpus has no original diagram assets. Its visual IDs remain for later review, while every visual has `aset: null` and `boleh_dipapar_bot: false`. Do not publish the private screenshot files without separate permission.
