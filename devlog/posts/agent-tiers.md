---
title: Letting an agent act, but only so far
tag: Build
state: draft
date:
summary: How Adjutant's tool tiers and approvals keep an LLM from doing anything I didn't sign off on.
---

## The problem

An agent that can only read is a search box. An agent that can act can also act wrongly. Adjutant runs scheduled and on-demand LLM agents against my homelab, so I needed a rule for what it may do without asking.

## Three tiers

Every tool is registered with a tier, and **the runner checks the tier before the call executes**. The model never decides its own permissions.

- **Read-only**: health checks, feeds, market data.
- **Auto**: safe actions that run on their own.
- **Approve**: the task pauses, I approve or reject it from the dashboard, and the task resumes.

## Exactly once

Approval is only useful if approving once means running once. Approved actions are persisted atomically and executed exactly once, so a retry or a crash can't run the same action twice.

> TODO: one concrete approval you have actually granted, and what the agent proposed.

## What it costs

> TODO: token spend per day or per briefing, and run time, from Adjutant's own tracking.
