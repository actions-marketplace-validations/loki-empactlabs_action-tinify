FROM node:22 AS builder
WORKDIR /usr/app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json .
COPY src ./src

RUN npm run build

FROM node:22
ENV EXIFTOOL_VERSION 13.59

# Install exiftool from source: https://exiftool.org/install.html#Unix
# Tarballs are hosted on SourceForge (exiftool.org no longer serves them
# directly), which permanently archives every release so the URL won't 404.
RUN wget -O exiftool.tar.gz "https://downloads.sourceforge.net/project/exiftool/Image-ExifTool-${EXIFTOOL_VERSION}.tar.gz" && \
  tar -xf exiftool.tar.gz && \
  cd "Image-ExifTool-${EXIFTOOL_VERSION}" && \
  perl Makefile.PL && \
  make && \
  make test && \
  make install && \
  cd .. && \
  rm -rf exiftool.tar.gz "Image-ExifTool-${EXIFTOOL_VERSION}"

# Fix "detected dubious ownership" issue:
# https://github.com/actions/runner-images/issues/6775#issuecomment-1410270956
# https://github.com/actions/checkout/issues/1169
RUN git config --system --add safe.directory /github/workspace

WORKDIR /usr/app

COPY package*.json ./
RUN npm ci --only=production

COPY --from=builder /usr/app/lib ./lib

CMD ["node", "/usr/app/lib/main.js"]
