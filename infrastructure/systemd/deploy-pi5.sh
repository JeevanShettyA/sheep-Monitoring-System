#!/bin/bash
set -e

echo "=========================================================="
echo " Smart Sheep Monitoring Platform - Raspberry Pi 5 Setup"
echo "=========================================================="

# 1. Update OS and install dependencies
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git mosquitto mosquitto-clients postgresql postgresql-contrib nginx

# 2. Configure PostgreSQL
sudo -u postgres psql -c "CREATE USER sheep_user WITH PASSWORD 'sheep_password';" || true
sudo -u postgres psql -c "CREATE DATABASE sheep_monitoring OWNER sheep_user;" || true

# 3. Configure Mosquitto
sudo cp ../mosquitto/mosquitto.conf /etc/mosquitto/conf.d/sheep.conf
sudo systemctl restart mosquitto
sudo systemctl enable mosquitto

# 4. Install Node.js LTS (v22+)
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt install -y nodejs
fi

# 5. Build Backend & Frontend
echo "[Build] Compiling Backend..."
cd ../../backend
npm ci
npm run build
npm run db:migrate
npm run db:seed

echo "[Build] Compiling Frontend..."
cd ../frontend
npm ci
npm run build

# 6. Deploy Frontend via Nginx
sudo rm -rf /var/www/html/*
sudo cp -r dist/* /var/www/html/
sudo cp ../infrastructure/nginx/nginx.conf /etc/nginx/sites-available/default
sudo systemctl restart nginx
sudo systemctl enable nginx

# 7. Install and start Backend Systemd Service
sudo cp ../infrastructure/systemd/sheep-backend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable sheep-backend
sudo systemctl restart sheep-backend

echo "=========================================================="
echo " Raspberry Pi 5 Deployment Complete!"
echo " Dashboard available at http://$(hostname -I | awk '{print $1}')"
echo "=========================================================="

