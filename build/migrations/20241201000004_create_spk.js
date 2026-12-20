"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
async function up(knex) {
    await knex.schema.createTable('spk', function (table) {
        table.uuid('id').primary().notNullable();
        table.uuid('vehicle_id').notNullable();
        table.string('spk_number', 50).notNullable().unique();
        table.text('service_description').notNullable();
        table.decimal('estimated_cost', 12, 2);
        table.decimal('actual_cost', 12, 2);
        table.enum('status', ['draft', 'in_progress', 'completed', 'cancelled']).defaultTo('draft');
        table.bigInteger('start_date');
        table.bigInteger('completion_date');
        table.text('notes');
        table.text('signature_data');
        table.bigInteger("created_at").notNullable();
        table.bigInteger("updated_at").notNullable();
        table.foreign('vehicle_id').references('id').inTable('vehicles').onDelete('CASCADE');
        table.index(['vehicle_id']);
        table.index(['spk_number']);
        table.index(['status']);
        table.index(['start_date']);
    });
}
async function down(knex) {
    await knex.schema.dropTable('spk');
}
//# sourceMappingURL=20241201000004_create_spk.js.map