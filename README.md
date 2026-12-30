# CloudPulse — Zero-Downtime Cross-Cloud Blue-Green Migration (Azure → AWS)

A production-style, end-to-end **Cross-Cloud Migration** lab demonstrating how to migrate a live 3-tier containerized application (**Node.js/Express + PostgreSQL 16 + Nginx**) from **Microsoft Azure (`BLUE v1.0`)** to **AWS EC2 (`GREEN v2.0`)** with zero data loss, live health monitoring, and DNS cutover.

---

### 2. Copy-Paste Ready `README.md` Code

Neeche diye gaye code block ke top-right **Copy** button par click karke seedha apne `README.md` mein paste kar do:

```markdown
# CloudPulse — Zero-Downtime Cross-Cloud Blue-Green Migration (Azure → AWS)

A production-style, end-to-end **Cross-Cloud Migration** project demonstrating how to migrate a live 3-tier containerized application (**Node.js/Express + PostgreSQL 16 + Nginx**) from **Microsoft Azure (`BLUE v1.0`)** to **AWS EC2 (`GREEN v2.0`)** with zero data loss, live health monitoring, and DNS cutover.

---

## Architecture

```text
                        [ Users / Browser ]
                                 │
              DNS: ahmad-devops-lab.duckdns.org (Short TTL)
                                 │
          ┌──────────────────────┴──────────────────────┐
          ▼ (BLUE — v1.0 Live)                          ▼ (GREEN — v2.0 Target)
   ┌──────────────────┐                          ┌──────────────────┐
   │   AZURE CLOUD    │                          │    AWS CLOUD     │
   │  Ubuntu 24.04 VM │                          │  Ubuntu 24.04 EC2│
   │  • Nginx (:80)   │                          │  • Nginx (:80)   │
   │  • Node API:5000 │                          │  • Node API:5000 │
   │  • PostgreSQL 16 │ ══ pg_dump / psql ════►  │  • PostgreSQL 16 │
   └──────────────────┘   (via SSH / SCP)        └──────────────────┘
```

---

## Tech Stack
* **Clouds:** Microsoft Azure (Source / Blue) & AWS EC2 (Target / Green)
* **Backend:** Node.js (Express REST API with `/health` & `/api/info`)
* **Frontend:** HTML / CSS / JavaScript (Dynamic Blue `v1.0` & Green `v2.0` UI)
* **Database:** PostgreSQL 16 (Alpine)
* **Reverse Proxy:** Nginx (Alpine)
* **Containerization:** Docker & Docker Compose
* **DNS:** DuckDNS (`ahmad-devops-lab.duckdns.org`)

---

## Project Structure

```text
cloudpulse-blue-green/
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── server.js
├── frontend/
│   └── index.html
├── gateway/
│   └── nginx.conf
├── scripts/
│   └── db-sync.sh
├── screenshots/
├── docker-compose.yml
├── .gitignore
└── README.md
```

---

## Step-by-Step Deployment & Migration

### Phase 1: Local Verification (WSL2)
```bash
docker compose up -d --build
docker ps
curl -s http://localhost:8080/health
```

![Local Docker Build](screenshots/01-local-docker-build.png)

---

### Phase 2: Deploy `BLUE v1.0` on Microsoft Azure
1. Provision an **Ubuntu Server 24.04 LTS** VM (`Standard_B2ats_v2`) with ports `22`, `80`, and `443` open.
2. Point `ahmad-devops-lab.duckdns.org` to the Azure Public IP (`<AZURE_IP>`).

![Azure VM Running](screenshots/02-azure-vm-running.png)

```bash
# Verify DNS & copy project to Azure
dig +short ahmad-devops-lab.duckdns.org
scp -r backend frontend gateway scripts docker-compose.yml azureuser@<AZURE_IP>:~/cloudpulse

# SSH into Azure VM
ssh azureuser@<AZURE_IP>
```

![Azure DNS & SSH](screenshots/03-azure-dns-ssh.png)

```bash
# Install Docker & Compose on Azure VM
sudo apt update && sudo apt install -y docker.io docker-compose-v2
sudo usermod -aG docker $USER
newgrp docker

# Configure BLUE v1.0 on port 80 and start
cd ~/cloudpulse
sed -i 's/LOCAL-WSL/AZURE-EASTASIA/g' docker-compose.yml
sed -i 's/"8080:80"/"80:80"/g' docker-compose.yml
docker compose up -d --build
```

![Azure BLUE v1.0 Live](screenshots/04-azure-blue-v1-live.png)

---

### Phase 3: Deploy `GREEN v2.0` on AWS EC2
1. Launch an **Ubuntu Server 24.04 LTS** EC2 instance (`t3.micro`) with ports `22`, `80`, and `443` allowed in the Security Group.

![AWS EC2 Running](screenshots/05-aws-ec2-running.png)

```bash
# Prepare SSH key permissions (local WSL)
mkdir -p ~/.ssh
cp /path/to/cloudpulse-aws.pem ~/.ssh/cloudpulse-aws.pem
chmod 400 ~/.ssh/cloudpulse-aws.pem

# Copy project to AWS EC2 & SSH
scp -i ~/.ssh/cloudpulse-aws.pem -r backend frontend gateway scripts docker-compose.yml ubuntu@<AWS_IP>:~/cloudpulse
ssh -i ~/.ssh/cloudpulse-aws.pem ubuntu@<AWS_IP>
```

```bash
# Install Docker & Compose on AWS EC2
sudo apt update && sudo apt install -y docker.io docker-compose-v2
sudo usermod -aG docker $USER
newgrp docker

# Configure GREEN v2.0 on port 80 and start
cd ~/cloudpulse
sed -i 's/APP_ENV: BLUE/APP_ENV: GREEN/g' docker-compose.yml
sed -i 's/APP_VERSION: "1.0"/APP_VERSION: "2.0"/g' docker-compose.yml
sed -i 's/LOCAL-WSL/AWS-EC2-GREEN/g' docker-compose.yml
sed -i 's/"8080:80"/"80:80"/g' docker-compose.yml
sudo docker compose up -d --build
```

![AWS GREEN v2.0 Before DB Sync](screenshots/06-aws-green-v2-empty.png)

---

### Phase 4: Live PostgreSQL Sync (Azure → AWS)
```bash
# 1. Dump live database from Azure BLUE
ssh azureuser@<AZURE_IP> "docker exec -i cloudpulse-db pg_dump -U postgres -d cloudpulse --clean --if-exists" > ~/cloudpulse-blue-green/azure_live_backup.sql

# 2. Verify backup file size
ls -lh ~/cloudpulse-blue-green/azure_live_backup.sql

# 3. Transfer dump to AWS EC2 and restore into GREEN DB
scp -i ~/.ssh/cloudpulse-aws.pem ~/cloudpulse-blue-green/azure_live_backup.sql ubuntu@<AWS_IP>:~/cloudpulse/
ssh -i ~/.ssh/cloudpulse-aws.pem ubuntu@<AWS_IP> "sudo docker exec -i cloudpulse-db psql -U postgres -d cloudpulse < ~/cloudpulse/azure_live_backup.sql"
```

![DB Sync pg_dump & Restore](screenshots/07-db-sync-pgdump-restore.png)

---

### Phase 5: DNS Cutover & Health Monitoring
1. Update the DuckDNS record IP from `<AZURE_IP>` to `<AWS_IP>`.
2. Monitor the live environment and verify zero downtime:

```bash
# Live health-check watcher
watch -n 2 'curl -s -w " | HTTP:%{http_code} | TIME:%{time_total}s\n" [http://ahmad-devops-lab.duckdns.org/health](http://ahmad-devops-lab.duckdns.org/health)'

# Dual environment verification
echo "=== BLUE (Azure Direct IP) ===" && curl -s -w " | HTTP:%{http_code}\n" http://<AZURE_IP>/health
echo "=== GREEN (Live Domain - AWS) ===" && curl -s -w " | HTTP:%{http_code}\n" [http://ahmad-devops-lab.duckdns.org/health](http://ahmad-devops-lab.duckdns.org/health)
```

![Cutover AWS GREEN v2.0 Live](screenshots/08-cutover-aws-green-live.png)
![Health Check Watch](screenshots/09-healthcheck-watch.png)
![Blue vs Green Health](screenshots/10-blue-vs-green-health.png)

---

## Cleanup / Destroy Resources (Zero Billing)

After verification, destroy cloud resources on both providers to avoid ongoing charges:

### Azure
* **Portal:** Resource Groups → `BGRG` → **Delete resource group**
* **CLI:**
  ```bash
  az group delete --name BGRG --yes --no-wait
  ```

### AWS
* **Console:** EC2 → Instances → Select `cloudpulse-green-ec2` → **Instance state** → **Terminate instance**
* **CLI:**
  ```bash
  aws ec2 terminate-instances --instance-ids <INSTANCE_ID>
  ```

### Security Hygiene
* Regenerate your **DuckDNS token** if exposed in screenshots.
* Ensure `.gitignore` excludes `*.sql`, `*.pem`, `backups/`, and `.env`.

```