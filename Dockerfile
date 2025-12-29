FROM node:20-alpine

# Diretório da aplicação dentro do container
WORKDIR /app

# Copiar apenas package.json e package-lock (se houver)
COPY package*.json ./

# Instalar dependências (inclui tsx, typescript e o que usares)
RUN npm install

# Copiar o resto do código
COPY . .

# Comando a executar quando o container arranca
CMD ["npx", "tsx", "src/seller.ts"]