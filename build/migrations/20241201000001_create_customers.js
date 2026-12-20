"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
async function up(knex) {
    await knex.schema.createTable('customers', function (table) {
        table.uuid('id').primary().notNullable();
        table.string('name', 255).notNullable();
        table.string('phone', 20);
        table.string('email', 255);
        table.text('address');
        table.bigInteger("created_at").notNullable();
        table.bigInteger("updated_at").notNullable();
        table.index(['name']);
        table.index(['phone']);
        table.index(['email']);
    });
}
async function down(knex) {
    await knex.schema.dropTable('customers');
}
//# sourceMappingURL=20241201000001_create_customers.js.map