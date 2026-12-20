"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
async function up(knex) {
    await knex.schema.createTable('service_records', function (table) {
        table.uuid('id').primary().notNullable();
        table.uuid('vehicle_id').notNullable();
        table.bigInteger('service_date').notNullable();
        table.text('description').notNullable();
        table.integer('mileage');
        table.decimal('cost', 12, 2);
        table.text('notes');
        table.bigInteger("created_at").notNullable();
        table.bigInteger("updated_at").notNullable();
        table.foreign('vehicle_id').references('id').inTable('vehicles').onDelete('CASCADE');
        table.index(['vehicle_id']);
        table.index(['service_date']);
    });
}
async function down(knex) {
    await knex.schema.dropTable('service_records');
}
//# sourceMappingURL=20241201000003_create_service_records.js.map