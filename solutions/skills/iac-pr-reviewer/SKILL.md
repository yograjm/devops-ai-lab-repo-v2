---
name: iac-pr-reviewer
description: Use when a pull request changes a file under iac/ (Terraform
  or Kubernetes manifests) and before it merges, to check it against a
  small, fixed rule set for security, cost and reliability issues. Never
  use to edit the PR itself -- it only reports findings.
---

## Inputs
- The diff of a pull request touching `iac/k8s/*.yaml` (or a future
  `iac/terraform/*.tf`).

## Rule set (fixed, not exhaustive -- this is a teaching example)
1. **Replica count** -- flag if `spec.replicas` is 0 (an accidental scale-
   to-zero) or greater than 10 (a likely cost/typo issue) for this service.
2. **Resource limits** -- flag if a container has no `resources.limits`, or
   a `cpu`/`memory` limit more than 4x this manifest's current committed
   value without an explanation in the PR description.
3. **Public exposure** -- flag any new `Service` of `type: LoadBalancer` or
   `NodePort` without an accompanying note on why external exposure is
   needed.
4. **Feature flags via env** -- flag any `env` change to
   `DIGEST_FEATURE_FLAG_INCLUDE_RATES` (or similarly named flags) that
   isn't called out by name in the PR description, since a flag flip is
   exactly the kind of change `diff_iac_drift` later checks for drift
   against.

## Output
- One finding per rule triggered: the file, the line, which rule, and a
  one-sentence explanation of the risk.
- If nothing triggers, say so explicitly -- don't stay silent.

## Never
- Edit the PR's files.
- Approve or merge anything -- this Skill only reports findings for a
  human reviewer to act on.
