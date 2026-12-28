---
bump: patch
---
`keeper commit` empties the authorship file only after the commit succeeds, and keeps paths added meanwhile. A failed commit used to lose the claim.
