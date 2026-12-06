---
title: The tunnel that only returned 502s
tag: Incident
state: draft
date:
summary: A cloudflared container recreated on the wrong Docker network, and how I traced it.
---

## What broke

After a cloudflared container was recreated, every hostname that tunnel served started returning **502 Bad Gateway**.

> TODO: when this happened, what you were changing at the time, and how you noticed (Uptime Kuma, ntfy, or a browser).

## Tracing it

Cloudflare could reach the connector. The connector could not reach the apps. The container had come back on a different Docker network from the services it was supposed to route to, so the container names in the tunnel's ingress rules no longer resolved.

> TODO: the commands you used to confirm it (for example `docker network inspect`) and what they showed.

## The fix

Put cloudflared back on the right network. Then, more importantly, declare every network join in Compose, including the ones that had only ever existed on the live server, so a recreated container always lands where it should.

## What I changed afterward

- Tunnel ingress targets container names, so no service needs a published host port.
- Network membership lives in Compose, not in someone's memory of a `docker network connect`.

> TODO: anything you would still change.
