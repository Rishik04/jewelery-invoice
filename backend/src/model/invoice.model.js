import mongoose from "mongoose";
import { STATUS } from "./role.js";

const invoiceItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
    required: true,
  },
  name: { type: String, required: true }, // product name snapshot
  category: { type: String }, // GOLD/SILVER/DIAMOND
  karat: { type: String }, // 18K/22K/etc
  hsnNumber: { type: String }, // snapshot HSN
  huid: { type: String, trim: true, uppercase: true }, // optional BIS Hallmark HUID
  grossWeight: { type: Number }, // optional gross weight (falls back to weight/net on old invoices)
  weight: { type: Number, required: true }, // net weight used for pricing
  quantity: { type: Number, required: true },
  rate: { type: Number, required: true },
  total: { type: Number, required: true }, // weight * quantity * rate
  makingCharges: { type: Number, required: true },
  otherCharges: { type: Number },
});

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    filePath: { type: String },
    customer: {
      _id: { type: mongoose.Schema.Types.ObjectId, ref: "Customer" }, // reference
      name: String,
      phone: String,
      email: String,
      address: String,
      pan: { type: String, uppercase: true, trim: true },
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    items: [invoiceItemSchema],
    subtotal: { type: Number },
    tax: { type: Number },
    totalAmount: { type: Number },
    status: {
      type: String,
      enum: Object.values(STATUS),
      default: Object.values(STATUS)[0],
    },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
invoiceSchema.index({ companyId: 1, invoiceNumber: 1 }, { unique: true });

const InvoiceModel = mongoose.model("Invoice", invoiceSchema);
export default InvoiceModel;
