"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
async function up(knex) {
    await knex.schema.alterTable('spk', function (table) {
        table.dropColumn('jarak_km');
    });
}
async function down(knex) {
    await knex.schema.alterTable('spk', function (table) {
        table.decimal('jarak_km', 8, 2).comment('Jarak tempuh dalam kilometer');
    });
}
//# sourceMappingURL=20241226000003_remove_jarak_km_from_spk.js.map