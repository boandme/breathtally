# Review (strict-judge pass)

| Criterion (weight) | Score /10 | Notes |
|---|---|---|
| Problem identification and relevance (15%) | 9 | Leading infectious killer of under-5s; manual breath counting documented as unreliable (WHO, Stratil 2021). |
| Innovation and originality (20%) | 8 | Video estimate + learned refusal gate + tap cross-check + IMCI cut-offs in one browser tool; research exists on video RR but not this workflow. |
| Technical implementation (25%) | 8 | On-device PCA motion extraction, zero-phase filters, spectral + onset estimates, trained logistic quality gate, API routes, 20 tests, held-out benchmark. |
| Practical application and impact (20%) | 7 | Clear users; limited by no real-child validation (stated openly). |
| Presentation and demonstration (20%) | 8 | Working demo with no camera needed, true rate revealed, 11 screenshots, method page. |

## Three biggest weaknesses found and what I changed
1. **Refusals gave a generic reason** ("signal quality too low"). Now the reasons are the features that pulled the model's score down the most (`explainRefusal` in `lib/analyze.ts`), with a test.
2. **Any clean periodic motion passes the quality gate** (Chrome's spinning test pattern scored 99%). The cross-check already catches it; added an explicit warning for rhythms of 90/min or faster, shown on accepted results, and documented the case in the writeup.
3. **Mobile counting flow was unverified.** Captured and checked the counting screen on a 390 px phone viewport (11-mobile-count.png).

## Remaining (not fixable here)
- No validation on real recordings; the next step is AIR-125 and clinical partners.
- No demo video (Devpost doesn't require one for this track).

## Verification
- `npm test`: 20 passed. `npm run build`: passes.
- No secrets or keys in the repo. All external references return HTTP 200 and were read to confirm the claims.
