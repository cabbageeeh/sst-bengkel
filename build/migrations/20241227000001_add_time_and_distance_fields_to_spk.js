"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
async function up(knex) {
    await knex.schema.alterTable('spk', function (table) {
        table.bigInteger('jam_masuk').comment('Timestamp jam masuk kendaraan');
        table.bigInteger('jam_janji_selesai').comment('Timestamp estimasi jam selesai');
        table.integer('jarak').comment('Jarak tempuh dalam kilometer - alias untuk kilometer');
        table.index(['jam_masuk']);
        table.index(['jam_janji_selesai']);
        table.index(['jarak']);
    });
}
async function down(knex) {
    await knex.schema.alterTable('spk', function (table) {
        table.dropIndex(['jam_masuk']);
        table.dropIndex(['jam_janji_selesai']);
        table.dropIndex(['jarak']);
        table.dropColumn('jam_masuk');
        table.dropColumn('jam_janji_selesai');
        table.dropColumn('jarak');
    });
}
//# sourceMappingURL=20241227000001_add_time_and_distance_fields_to_spk.js.map