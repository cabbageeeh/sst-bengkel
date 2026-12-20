"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config = {
    development: {
        client: "better-sqlite3",
        connection: {
            filename: "./dev.sqlite3"
        },
        useNullAsDefault: true,
        pool: {
            afterCreate: (conn, cb) => {
                conn.pragma('foreign_keys = ON');
                cb();
            }
        }
    },
    production: {
        client: "better-sqlite3",
        connection: {
            filename: process.env.SST_DATABASE_PATH || "./production.sqlite3"
        },
        useNullAsDefault: true,
        pool: {
            afterCreate: (conn, cb) => {
                conn.pragma('foreign_keys = ON');
                cb();
            }
        }
    },
};
exports.default = config;
//# sourceMappingURL=knexfile.js.map