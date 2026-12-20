"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
async function up(knex) {
    await knex.schema.createTable('spk_items', function (table) {
        table.uuid('id').primary().notNullable();
        table.uuid('spk_id').notNullable();
        table.string('item_name', 255).notNullable();
        table.text('description');
        table.integer('quantity').defaultTo(1);
        table.decimal('unit_price', 12, 2).notNullable();
        table.decimal('total_price', 12, 2).notNullable();
        table.enum('type', ['service', 'part', 'other']).defaultTo('service');
        table.bigInteger("created_at").notNullable();
        table.bigInteger("updated_at").notNullable();
        table.foreign('spk_id').references('id').inTable('spk').onDelete('CASCADE');
        table.index(['spk_id']);
        table.index(['type']);
    });
}
async function down(knex) {
    await knex.schema.dropTable('spk_items');
}
//# sourceMappingURL=20241201000005_create_spk_items.js.map