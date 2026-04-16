---
name: Feature Request
about: Request a new RPC method, SDK feature, or improvement
title: "[feat] "
labels: ["enhancement"]
assignees: []
---

## SDK

- [ ] TypeScript (`@pecunovus/sdk`)
- [ ] Python (`pecu-sdk`)
- [ ] Go (`pecu-sdk-go`)
- [ ] All SDKs

## Is this a new RPC method?

- [ ] Yes — the Pecu Novus node exposes this method but the SDK doesn't wrap it yet
- [ ] No — this is a new SDK-level helper or feature

## RPC Method (if applicable)

<!-- e.g. pecu_getStakingRewards -->

## Describe the Feature

<!-- Clear and concise description of what you want -->

## Proposed API

**TypeScript:**
```ts
await client.methodName(param1, param2);
```

**Python:**
```python
client.method_name(param1, param2)
```

**Go:**
```go
result, err := client.MethodName(ctx, param1, param2)
```

## Motivation

<!-- Why is this needed? What problem does it solve? -->

## Alternatives Considered

<!-- Any workarounds you've tried -->
