"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
async function up(knex) {
    await knex.schema.alterTable('spk', function (table) {
        table.dropIndex(['start_date']);
    });
    await knex.schema.raw('ALTER TABLE spk RENAME COLUMN start_date TO tanggal_masuk');
    await knex.schema.raw('ALTER TABLE spk RENAME COLUMN completion_date TO tanggal_keluar');
    await knex.schema.alterTable('spk', function (table) {
        table.index(['tanggal_masuk']);
    });
}
async function down(knex) {
    await knex.schema.alterTable('spk', function (table) {
        table.dropIndex(['tanggal_masuk']);
    });
    await knex.schema.raw('ALTER TABLE spk RENAME COLUMN tanggal_masuk TO start_date');
    await knex.schema.raw('ALTER TABLE spk RENAME COLUMN tanggal_keluar TO completion_date');
    await knex.schema.alterTable('spk', function (table) {
        table.index(['start_date']);
    });
}
//# sourceMappingURL=20241201000008_rename_spk_date_fields.js.map