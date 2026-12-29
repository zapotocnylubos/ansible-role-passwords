# Ansible role: passwords

[![CI](https://github.com/zapotocnylubos/ansible-role-passwords/actions/workflows/ci.yml/badge.svg)](https://github.com/zapotocnylubos/ansible-role-passwords/actions/workflows/ci.yml)

A password manager of your own: each person's logins, those a team shares, and links that hand a password to someone
outside.

It is [Vaultwarden](https://github.com/dani-garcia/vaultwarden) as a Compose stack, deployed by
[`zapotocnylubos.compose_app`](https://github.com/zapotocnylubos/ansible-role-compose-app). People use it with the
[Bitwarden apps](https://bitwarden.com/download/) for phones, computers and browsers, or in the browser at its address.

## What you get

- **A vault for each person,** encrypted on their device: the server stores what it cannot read.
- **Shared logins,** in an organization whose members see the collections you give them.
- **Send:** a link that shows a password or a file to someone without an account, a set number of times and until a set
  day.
- **Closed:** only the command `passwords` on the host lets someone make an account. There is no sign-up, no admin page,
  and nobody with an account can let a stranger in.
- **A whole copy with one command,** taken before each change too.
- **Locked down:** it runs without root, read-only, with every capability dropped. Its settings reach it only as a
  Compose secret.
- A pinned version, updated by Renovate. Safe to run again; check mode changes nothing.

## Requirements

- Docker Engine with the Compose plugin, for example from
  [`zapotocnylubos.docker`](https://github.com/zapotocnylubos/ansible-role-docker).
- **A front that ends TLS** for its name, passes WebSockets, and sets `X-Real-IP` to the client's address, by which
  guessing is slowed down: Traefik does all of it by itself. The web vault works over HTTPS only.

## Install

```yaml
# requirements.yml
roles:
  - name: zapotocnylubos.passwords
    src: git+https://github.com/zapotocnylubos/ansible-role-passwords.git
    version: v1.0.0
  - name: zapotocnylubos.compose_app
    src: git+https://github.com/zapotocnylubos/ansible-role-compose-app.git
    version: v1.0.3
collections:
  - name: community.docker
    version: 5.4.2
```

## Quick start

```yaml
# host_vars/tools.yml
passwords_url: https://passwords.example.com
```

```yaml
# playbook.yml
- name: Passwords
  hosts: tools
  become: true
  roles:
    - zapotocnylubos.passwords
```

Put the front in place, then make the first account:

1. On the host: `sudo passwords invite jane@example.com`.
2. Open the address it prints and make the account with that email address. **Nobody can recover the master password,**
   so keep it on paper too, somewhere safe.
3. In **Settings → Security → Two-step login**, turn it on, and keep the recovery code with the paper.
4. In a Bitwarden app, choose **Self-hosted** on the sign-in page and give it `https://passwords.example.com`.

For a team, make an organization in the web vault, turn on its policy **Require two-step login**, and add people to it
once each has an account made as above.

## Options

| Variable                        | Default  | What it does                                                                   |
| ------------------------------- | -------- | ------------------------------------------------------------------------------ |
| `passwords_url`                 | required | The address people and their apps reach it at, `https://<host>` with no path. Passkeys and security keys stop signing in when it changes. |
| `passwords_port`                | `8222`   | The port on the host's loopback where it answers; empty publishes nothing.     |
| `passwords_settings`            | `{}`     | Any other of [Vaultwarden's settings](https://github.com/dani-garcia/vaultwarden/blob/main/.env.template), such as `SMTP_HOST`. May hold secrets. |
| `passwords_vaultwarden_version` | pinned   | Vaultwarden's exact version.                                                   |

The stack is `passwords` in `/srv/passwords`, its service `vaultwarden`, its network `passwords`. A front on that
network reaches it as `passwords-vaultwarden-1:80`. A container, network, directory or command of its name without the
role's marker in `/var/lib/passwords-role` is refused, never adopted.

## The accounts

As root on the host:

| Command                     | What it does                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------- |
| `passwords list`            | Every account, its state, whether it has two-step login, and when it was last used. |
| `passwords invite EMAIL`    | Lets this person make an account.                                                  |
| `passwords disable EMAIL`   | Signs them out and lets them in no more. Their vault stays.                        |
| `passwords enable EMAIL`    | Lets them in again.                                                                |
| `passwords reset-2fa EMAIL` | Takes their two-step login away, when they lost it and its recovery code.          |
| `passwords delete EMAIL`    | Deletes the account and its vault for good, once you type the address again.       |

An app that is open notices `disable` when it next asks the server; until then it shows what it has.

An organization that requires two-step login suspends a member when `reset-2fa` takes theirs away. Once they have set it
up again, its owner restores them on the organization's members page.

Vaultwarden has these on an admin page. The command starts one for its own few seconds, inside the container, where
nothing outside reaches it.

## Good to know

- **Keep what restores this server elsewhere too:** the login to its provider, the key of its backups, the password of
  your Ansible Vault. Otherwise losing the server loses what brings it back.
- **When someone leaves,** disable their account, and change the passwords they could see: they may have kept them.
- **Without mail** there are no invitations by mail, no codes by mail and no notice of a sign-in from a new device. An
  invited address belongs to whoever makes the account first, so invite people when they are ready. To send mail, set
  `SMTP_HOST`, `SMTP_FROM`, `SMTP_USERNAME` and `SMTP_PASSWORD` in `passwords_settings`; an invited person then makes
  their account from the link they are sent.
- **While it is away,** the apps still show what they last synced. Nothing new is saved.
- **A phone** learns of a change when its app is opened or synced. To push changes to it, ask Bitwarden for an
  [installation id and key](https://bitwarden.com/host/) and set `PUSH_ENABLED`, `PUSH_INSTALLATION_ID` and
  `PUSH_INSTALLATION_KEY`; Bitwarden's servers then learn when a vault changes, never what is in it.
- **Behind a VPN,** a Send opens only for who is on it.
- **What the server does see:** email addresses, when each is used, password hints, the secrets of two-step login, and
  the names of the sites in a vault, whose icons the apps ask it for. Each person can turn the icons off in their app;
  `DISABLE_ICON_DOWNLOAD: true` only stops the server from fetching them.
- **Guessing from the host itself** is not slowed down, as what connects directly can claim any address. With a front on
  its network, `passwords_port: ""` closes that way.
- **To let people invite strangers** to their organizations, set `INVITATIONS_ALLOWED: true`: each then also makes an
  account here.

## Backup

A whole copy, while it runs:

```sh
passwords backup > /root/passwords.tar
```

And back, in place of what is there:

```sh
cd /srv/passwords
docker compose stop
rm -rf data/*
tar --extract --directory data --file /root/passwords.tar
docker compose up --detach --wait
```

The vaults in it are encrypted with their owners' master passwords. The rest is not: email addresses, password hints,
the secrets of everyone's two-step login, and the key that signs sessions. Keep it as you keep a secret.

## Upgrading and rolling back

A new version changes the database at its first start. The role takes a copy to `/var/backups/compose-app/passwords`
before every change and keeps the last three. While the service cannot start, as with a wrong setting, there is none to
take: correct the setting and apply again.

To go back:

1. Copy the one from before the upgrade elsewhere, as each further run takes another and drops the oldest.
2. Put the earlier `passwords_vaultwarden_version` and apply. It may fail, as the database is still the new version's.
3. Put the copy back as [above](#backup), with `zstdcat <copy> | tar --extract --directory data` in place of the `tar`
   there. What was saved since is lost, but for what an app can still show.

## Recipes

**On a VPN only, with [`zapotocnylubos.internal_proxy`](https://github.com/zapotocnylubos/ansible-role-internal-proxy)**
on the same host, the safest start:

```yaml
passwords_url: https://passwords.internal.example.com
passwords_port: ""
internal_proxy_domain: internal.example.com
internal_proxy_routes:
  - name: passwords
    backend: http://passwords-vaultwarden-1:80
internal_proxy_networks:
  - name: passwords
```

**On the internet, with [`zapotocnylubos.pangolin`](https://github.com/zapotocnylubos/ansible-role-pangolin),** so a
Send opens for anyone: a public resource without Pangolin's own sign-in, which the apps cannot pass:

```yaml
passwords_port: ""
pangolin_site_networks:
  - name: passwords
pangolin_site_resources:
  passwords:
    name: Passwords
    protocol: http
    full-domain: passwords.example.com
    auth:
      sso-enabled: false
    targets:
      - hostname: passwords-vaultwarden-1
        port: 80
        method: http
```

**Back it up** with [`zapotocnylubos.backup`](https://github.com/zapotocnylubos/ansible-role-backup):

```yaml
backup_jobs:
  - name: passwords
    command: passwords backup > "$BACKUP_DIR/passwords.tar"
    restore_check: files/restore-checks/passwords.sh
```

```sh
#!/bin/sh
# The copy holds a sound database with an account in it, and the key that signs sessions.
set -eu
cd "$(mktemp -d)"
tar --extract --no-same-owner --file "$RESTORE_DIR/dump/passwords.tar" db.sqlite3 rsa_key.pem
python3 -c '
import sqlite3
database = sqlite3.connect("db.sqlite3")
assert database.execute("PRAGMA integrity_check").fetchone() == ("ok",)
assert database.execute("SELECT count(*) FROM users").fetchone()[0] > 0
'
```

**Watch it** with [`zapotocnylubos.monitoring`](https://github.com/zapotocnylubos/ansible-role-monitoring), through the
front:

```yaml
monitoring_uptime_checks:
  - name: passwords
    url: https://passwords.example.com/alive
    conditions:
      - "[STATUS] == 200"
```

## Development

```sh
bin/setup                   # the pinned tools in .venv, the collections, and the roles it uses
.venv/bin/yamllint .
.venv/bin/ansible-lint
.venv/bin/molecule test     # a host with Docker inside: needs Docker
```

Molecule runs a Debian 13 host with Docker inside, and the stack behind a front that ends TLS. The tests cover:
- no sign-up uninvited, and no admin page;
- two people invited as this page says, who make their accounts;
- Bitwarden's own client signing in, keeping a password and reading it back, with nothing of it readable on the server;
- a Send opened once by someone without an account, and not again;
- a copy, the loss of all data, and the way back with a password and an attached file; the restore check above on that
  copy;
- a lost two-step login taken away, an account disabled, which ends its session, enabled and deleted;
- the command killed midway, which leaves nothing running;
- a wrong setting, which stops the service, and its correction;
- the port on the loopback only, one process without root, and no secret in the container's configuration;
- refusals: an address with a path, a bad port, a setting that would open sign-ups or the admin page, an empty one or
  one of two lines, and a stack the role did not make; nothing changed by any;
- no port published when `passwords_port` is empty, and the copy taken before that change;
- healthy past three health checks, never restarted or killed for its memory;
- check mode on a fresh host and on a converged one, and idempotence.

## License

MIT
