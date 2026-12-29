# Bitwarden's own client, and what a person does in the web vault that it cannot: make an account, set up two-step login.
FROM node:24-trixie-slim
RUN npm install --global @bitwarden/cli@2026.11.2
COPY person.js /person.js
ENV NODE_EXTRA_CA_CERTS=/root.crt
CMD ["sleep", "infinity"]
