"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
async function up(knex) {
    await knex.schema.alterTable('spk', function (table) {
        table.integer('kilometer').comment('Kilometer kendaraan saat masuk service');
        table.text('keluhan').comment('Keluhan atau masalah yang dilaporkan customer');
        table.decimal('jarak_km', 8, 2).comment('Jarak tempuh dalam kilometer');
        table.index(['kilometer']);
    });
}
async function down(knex) {
    await knex.schema.alterTable('spk', function (table) {
        table.dropIndex(['kilometer']);
        table.dropColumn('kilometer');
        table.dropColumn('keluhan');
        table.dropColumn('jarak_km');
    });
}
//# sourceMappingURL=20241226000002_add_missing_fields_to_spk.js.map