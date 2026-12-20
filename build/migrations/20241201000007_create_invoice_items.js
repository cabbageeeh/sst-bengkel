"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
async function up(knex) {
    await knex.schema.createTable('invoice_items', function (table) {
        table.uuid('id').primary().notNullable();
        table.uuid('invoice_id').notNullable();
        table.string('item_name', 255).notNullable();
        table.text('description');
        table.integer('quantity').defaultTo(1);
        table.decimal('unit_price', 12, 2).notNullable();
        table.decimal('total_price', 12, 2).notNullable();
        table.enum('type', ['service', 'part', 'other']).defaultTo('service');
        table.bigInteger("created_at").notNullable();
        table.bigInteger("updated_at").notNullable();
        table.foreign('invoice_id').references('id').inTable('invoices').onDelete('CASCADE');
        table.index(['invoice_id']);
        table.index(['type']);
    });
}
async function down(knex) {
    await knex.schema.dropTable('invoice_items');
}
//# sourceMappingURL=20241201000007_create_invoice_items.js.map