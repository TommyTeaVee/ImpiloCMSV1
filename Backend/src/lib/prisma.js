require("dotenv").config();

const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("@prisma/client");
const { normalizeMediaUrl, normalizeProvider } = require("./mediaUrl");

const connectionString = process.env.DATABASE_URL;

const adapter = new PrismaPg({
  connectionString
});

const base = new PrismaClient({
  adapter
});

// Every media address read from the database comes out as today's R2 address, wherever it is
// read (articles, magazine pages, media library, SSR), even for rows saved in the CloudFront days.
// The data itself is fixed by scripts/migrate-media-urls.js; this keeps old rows safe meanwhile.
const prisma = base.$extends({
  result: {
    mediaAsset: {
      url: {
        needs: { url: true },
        compute: (m) => normalizeMediaUrl(m.url)
      },
      provider: {
        needs: { provider: true, url: true },
        compute: (m) => normalizeProvider(m.provider, m.url)
      }
    },
    magazineIssue: {
      coverUrl: {
        needs: { coverUrl: true },
        compute: (i) => normalizeMediaUrl(i.coverUrl)
      }
    },
    user: {
      avatarUrl: {
        needs: { avatarUrl: true },
        compute: (u) => normalizeMediaUrl(u.avatarUrl)
      }
    }
  }
});

module.exports = prisma;
