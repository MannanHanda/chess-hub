# Putting Chess Hub online

For one small Ubuntu server on Azure, paid for by Azure for Students. Menu names change now and then. Checked 24 December 2026.

```
visitor --HTTPS--> Caddy --> the app (127.0.0.1:3001) --> one SQLite file on the server's disk
                                                              \--> a daily copy in Azure Storage
```

## 1. Before you start

- Azure for Students is active, and `npm run check` passes.
- You own a web address. Below it is `ADDRESS`, such as `mychess.app`.

## 2. Make the server

In the [Azure portal](https://portal.azure.com), **Virtual machines**, **Create**:

| Setting | Choose |
| --- | --- |
| Resource group | New: `chess-hub`. Everything goes in here, so it can all be deleted together |
| Region | The nearest one Azure lets you use. If you see `RequestDisallowedByAzure`, student accounts can't use that region, so try another |
| Image | Ubuntu Server 24.04 LTS |
| Size | **B2ats v2**, or another marked "free services eligible" |
| Sign-in | SSH public key, generate a new pair. Username: `mannan` |
| Inbound ports | SSH (22), HTTP (80), HTTPS (443) |
| Disk | Premium SSD, 64 GiB, which is the size in the free allowance |
| Management tab | Switch on **system assigned managed identity**. Switch off auto-shutdown |

Read the price on the last screen before pressing **Create**. Download the key file when asked and move it to `C:\Users\<you>\.ssh\`. Never put it in the project folder.

On the server's **Networking** page, check that its public IP address is **Static**. Then in **Cost Management**, **Budgets**, make a $5 a month budget that emails you.

## 3. Point the address at it

At Name.com, under DNS records, add an **A** record with the server's public IP address. The host is the part in front of your domain: `chess` for `chess.oddgambit.dev`, or empty for the domain itself. Check it from PowerShell. It should print that IP:

```
Resolve-DnsName ADDRESS
```

## 4. Prepare the server, once

From the project folder in PowerShell:

```
scp -i $HOME\.ssh\KEYFILE.pem -r deploy mannan@ADDRESS:
ssh -i $HOME\.ssh\KEYFILE.pem mannan@ADDRESS
```

You are now typing on the server:

```
sudo bash deploy/setup.sh ADDRESS
sudo nano /etc/chess-hub.env
```

Fill in `CONTACT_EMAIL`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Save with Ctrl+O and Enter, leave with Ctrl+X, then type `exit`.

## 5. Tell Google about the address

In the Google Auth Platform:

- **Clients:** add the redirect address `https://ADDRESS/api/auth/callback/google`. Keep the localhost one.
- **Branding:** home page `https://ADDRESS`, privacy page `https://ADDRESS/privacy`.
- **Audience:** press **Publish app** when you're ready to invite people. Until then only your test users can sign in.

## 6. Put it live

From the project folder on your own computer:

```
npm run deploy -- -Server mannan@ADDRESS -Key $HOME\.ssh\KEYFILE.pem
```

This runs the checks, builds the pages, sends the committed code, backs up the live database and switches over. If the new version doesn't start, the old one goes back by itself. Use the same command for every later version.

Open `https://ADDRESS`. The first visit can take a minute while Caddy gets its certificate.

## 7. Bring your own games (optional)

Do this before inviting anyone, because it replaces the live database.

```
npm run db:backup
scp -i $HOME\.ssh\KEYFILE.pem data\backups\NEWEST.db.gz mannan@ADDRESS:
ssh -i $HOME\.ssh\KEYFILE.pem mannan@ADDRESS "sudo bash deploy/restore.sh NEWEST.db.gz && rm NEWEST.db.gz"
```

Sign in with the same Google account and your games are there.

## 8. Backups away from the server

1. Create a **Storage account** in the same resource group and region: Standard, LRS. On the **Data protection** tab, switch **off** soft delete for blobs and containers. Otherwise deleted data stays longer than the privacy page promises.
2. Inside it, make a private container called `backups`.
3. **Lifecycle management**, add a rule: delete blobs more than **6** days after they were created. The rule can take a day or so to run, which keeps the promise of eight days.
4. On the container, **Access control (IAM)**, add the role **Storage Blob Data Contributor** to the server's managed identity.
5. On the server, set `BACKUP_CONTAINER_URL=https://NAME.blob.core.windows.net/backups` in `/etc/chess-hub.env`, then `sudo systemctl restart chess-hub`.

The `/owner` page says whether the newest backup has been copied. After the first one, download it from the portal and unpack it with `npm run db:restore -- <file>`. A backup nobody has restored is only a hope.

## Looking after it

| To | On the server |
| --- | --- |
| See if it's running | `systemctl status chess-hub` |
| Read its log | `journalctl -u chess-hub -n 100` |
| Change a setting | `sudo nano /etc/chess-hub.env`, then `sudo systemctl restart chess-hub` |
| Go back to a backup | `sudo bash deploy/restore.sh <file>`. Then delete again anyone who left since |
| Check memory and disk | `free -h` and `df -h` |
| Update Node and Caddy, monthly | `sudo apt update && sudo apt upgrade` |

Ubuntu's security updates install themselves. Restart once a month from the Azure portal so they all take effect. The app comes back by itself.

If the student credit runs out, Azure switches the server off. Keep a recent backup on your own computer near the end of the year, and renew before the date.
