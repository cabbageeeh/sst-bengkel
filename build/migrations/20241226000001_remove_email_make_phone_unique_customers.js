"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.up = up;
exports.down = down;
async function up(knex) {
    await knex.schema.alterTable('customers', function (table) {
        table.dropIndex(['email']);
        table.dropColumn('email');
        table.string('phone', 20).notNullable().unique().alter();
    });
}
async function down(knex) {
    await knex.schema.alterTable('customers', function (table) {
        table.string('phone', 20).alter();
        table.string('email', 255);
        table.index(['phone']);
        table.index(['email']);
    });
}
//# sourceMappingURL=20241226000001_remove_email_make_phone_unique_customers.js.map