"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const DB_1 = __importDefault(require("../services/DB"));
const uuid_1 = require("uuid");
class InvoiceController {
    async index(request, response) {
        try {
            const page = parseInt(request.query.page) || 1;
            const limit = parseInt(request.query.limit) || 10;
            const search = request.query.search || "";
            const status = request.query.status || "";
            const offset = (page - 1) * limit;
            let query = DB_1.default.from("invoices")
                .select("invoices.*", "spk.spk_number", "vehicles.license_plate", "customers.name as customer_name")
                .leftJoin("spk", "invoices.spk_id", "spk.id")
                .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
                .leftJoin("customers", "vehicles.customer_id", "customers.id");
            if (search) {
                query = query.where(function () {
                    this.where("invoices.invoice_number", "like", `%${search}%`)
                        .orWhere("spk.spk_number", "like", `%${search}%`)
                        .orWhere("customers.name", "like", `%${search}%`);
                });
            }
            if (status) {
                query = query.where("invoices.status", status);
            }
            const totalItems = await query.clone().count("* as count").first();
            const totalPages = Math.ceil(totalItems?.count / limit);
            const invoices = await query
                .orderBy("invoices.created_at", "desc")
                .limit(limit)
                .offset(offset);
            return response.inertia("invoices/index", {
                invoices,
                pagination: {
                    current_page: page,
                    total_pages: totalPages,
                    total_items: totalItems?.count,
                    per_page: limit
                },
                search,
                status,
                success: request.query.success || null
            });
        }
        catch (error) {
            console.error('Error fetching invoices:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil data invoice"
            });
        }
    }
    async create(request, response) {
        try {
            const availableSPKs = await DB_1.default.from("spk")
                .select("spk.*", "vehicles.license_plate", "customers.name as customer_name")
                .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .leftJoin("invoices", "spk.id", "invoices.spk_id")
                .where("spk.status", "completed")
                .whereNull("invoices.id")
                .orderBy("spk.tanggal_keluar", "desc");
            return response.inertia("invoices/create", {
                availableSPKs
            });
        }
        catch (error) {
            console.error('Error loading invoice create page:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat memuat halaman"
            });
        }
    }
    async store(request, response) {
        try {
            const { spk_id, tax_amount, discount_amount, notes } = await request.json();
            if (!spk_id) {
                return response.status(400).json({
                    error: "SPK harus dipilih"
                });
            }
            const spk = await DB_1.default.from("spk")
                .where("id", spk_id)
                .first();
            if (!spk) {
                return response.status(404).json({
                    error: "SPK tidak ditemukan"
                });
            }
            const spkItems = await DB_1.default.from("spk_items")
                .where("spk_id", spk_id)
                .orderBy('created_at');
            const subtotal = spkItems.reduce((total, item) => {
                return total + (parseFloat(item.total_price) || 0);
            }, 0);
            const taxAmt = parseFloat(tax_amount) || 0;
            const discountAmt = parseFloat(discount_amount) || 0;
            const totalAmount = subtotal + taxAmt - discountAmt;
            const currentDate = new Date();
            const year = currentDate.getFullYear();
            const month = String(currentDate.getMonth() + 1).padStart(2, '0');
            const lastInvoice = await DB_1.default.from("invoices")
                .where("invoice_number", "like", `INV-${year}${month}%`)
                .orderBy("invoice_number", "desc")
                .first();
            let sequence = 1;
            if (lastInvoice) {
                const lastSequence = parseInt(lastInvoice.invoice_number.split('-')[2]);
                sequence = lastSequence + 1;
            }
            const invoiceNumber = `INV-${year}${month}-${String(sequence).padStart(4, '0')}`;
            const now = Date.now();
            const invoiceData = {
                id: (0, uuid_1.v4)(),
                spk_id,
                invoice_number: invoiceNumber,
                subtotal,
                tax_amount: taxAmt,
                discount_amount: discountAmt,
                total_amount: totalAmount,
                status: 'paid',
                invoice_date: now,
                paid_date: now,
                notes: notes?.trim() || null,
                created_at: now,
                updated_at: now
            };
            await DB_1.default.from("invoices").insert(invoiceData);
            if (spkItems.length > 0) {
                const invoiceItemsData = spkItems.map(item => ({
                    id: (0, uuid_1.v4)(),
                    invoice_id: invoiceData.id,
                    item_name: item.item_name,
                    description: item.description,
                    quantity: item.quantity,
                    unit_price: item.unit_price,
                    total_price: item.total_price,
                    type: item.type,
                    created_at: now,
                    updated_at: now
                }));
                await DB_1.default.from("invoice_items").insert(invoiceItemsData);
            }
            return response.redirect("/invoices?success=Invoice berhasil dibuat");
        }
        catch (error) {
            console.error('Error creating invoice:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat membuat invoice"
            });
        }
    }
    async show(request, response) {
        try {
            const { id } = request.params;
            const invoice = await DB_1.default.from("invoices")
                .select("invoices.*", "spk.spk_number", "spk.service_description", "vehicles.license_plate", "vehicles.brand", "vehicles.model", "customers.name as customer_name", "customers.phone as customer_phone", "customers.address as customer_address")
                .leftJoin("spk", "invoices.spk_id", "spk.id")
                .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .where("invoices.id", id)
                .first();
            if (!invoice) {
                return response.status(404).json({
                    error: "Invoice tidak ditemukan"
                });
            }
            const invoiceItems = await DB_1.default.from("invoice_items")
                .where("invoice_id", id)
                .orderBy('created_at');
            return response.inertia("invoices/show", {
                invoice,
                invoiceItems
            });
        }
        catch (error) {
            console.error('Error fetching invoice:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat mengambil data invoice"
            });
        }
    }
    async edit(request, response) {
        try {
            const { id } = request.params;
            const invoice = await DB_1.default.from("invoices")
                .where("id", id)
                .first();
            if (!invoice) {
                return response.status(404).json({
                    error: "Invoice tidak ditemukan"
                });
            }
            const spk = await DB_1.default.from("spk")
                .select("spk.*", "vehicles.license_plate", "customers.name as customer_name")
                .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .where("spk.id", invoice.spk_id)
                .first();
            return response.inertia("invoices/edit", {
                invoice,
                spk
            });
        }
        catch (error) {
            console.error('Error loading invoice edit page:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat memuat halaman"
            });
        }
    }
    async update(request, response) {
        try {
            const { id } = request.params;
            const { tax_amount, discount_amount, status, notes } = await request.json();
            const currentInvoice = await DB_1.default.from("invoices")
                .where("id", id)
                .first();
            if (!currentInvoice) {
                return response.status(404).json({
                    error: "Invoice tidak ditemukan"
                });
            }
            const subtotal = parseFloat(currentInvoice.subtotal);
            const taxAmt = parseFloat(tax_amount) || 0;
            const discountAmt = parseFloat(discount_amount) || 0;
            const totalAmount = subtotal + taxAmt - discountAmt;
            const updateData = {
                tax_amount: taxAmt,
                discount_amount: discountAmt,
                total_amount: totalAmount,
                status,
                notes: notes?.trim() || null,
                updated_at: Date.now()
            };
            if (status === 'paid' && currentInvoice.status !== 'paid') {
                updateData.paid_date = Date.now();
            }
            const updated = await DB_1.default.from("invoices")
                .where("id", id)
                .update(updateData);
            if (!updated) {
                return response.status(404).json({
                    error: "Invoice tidak ditemukan"
                });
            }
            return response.status(200).json({
                success: true,
                message: "Invoice berhasil diperbarui"
            });
        }
        catch (error) {
            console.error('Error updating invoice:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat memperbarui invoice"
            });
        }
    }
    async destroy(request, response) {
        try {
            const { id } = request.params;
            const deleted = await DB_1.default.from("invoices")
                .where("id", id)
                .del();
            if (!deleted) {
                return response.status(404).json({
                    error: "Invoice tidak ditemukan"
                });
            }
            return response.redirect("/invoices?success=Invoice berhasil dihapus");
        }
        catch (error) {
            console.error('Error deleting invoice:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat menghapus invoice"
            });
        }
    }
    async printPdf(request, response) {
        try {
            const { id } = request.params;
            const invoice = await DB_1.default.from("invoices")
                .select("invoices.*", "spk.spk_number", "spk.service_description", "vehicles.license_plate", "vehicles.brand", "vehicles.model", "customers.name as customer_name", "customers.phone as customer_phone", "customers.address as customer_address")
                .leftJoin("spk", "invoices.spk_id", "spk.id")
                .leftJoin("vehicles", "spk.vehicle_id", "vehicles.id")
                .leftJoin("customers", "vehicles.customer_id", "customers.id")
                .where("invoices.id", id)
                .first();
            if (!invoice) {
                return response.status(404).json({
                    error: "Invoice tidak ditemukan"
                });
            }
            const invoiceItems = await DB_1.default.from("invoice_items")
                .where("invoice_id", id)
                .orderBy('created_at');
            return response.inertia("invoices/pdf", {
                invoice,
                invoiceItems
            });
        }
        catch (error) {
            console.error('Error generating invoice PDF:', error);
            return response.status(500).json({
                error: "Terjadi kesalahan saat membuat PDF invoice"
            });
        }
    }
}
exports.default = new InvoiceController();
//# sourceMappingURL=InvoiceController.js.map