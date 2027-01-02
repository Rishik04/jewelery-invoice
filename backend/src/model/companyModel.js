import mongoose from "mongoose";

// Company Schema
const companySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
  },
  address: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Address",
  },
  bank: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Bank",
  },
  gstin: {
    type: String,
    unique: true,
    sparse: true,
  },
  hallMarkNumber: {
    type: String,
    unique: true,
    sparse: true,
  },
  email: {
    type: String,
  },
  phone: [String],
  termsConditions: [String],
  dailyRates: {
    gold24k: { type: Number, default: 0 },
    gold22k: { type: Number, default: 0 },
    gold18k: { type: Number, default: 0 },
    gold14k: { type: Number, default: 0 },
    silver: { type: Number, default: 0 },
    updatedAt: { type: Date },
  },
  invoiceSettings: {
    invoicePrefix: { type: String, default: "SJ", trim: true, uppercase: true },
    cgstRate: { type: Number, default: 1.5 },
    sgstRate: { type: Number, default: 1.5 },
    requirePanAbove2L: { type: Boolean, default: true },
    watermarkMode: {
      type: String,
      enum: ["off", "text", "logo"],
      default: "text",
    },
    watermarkOpacity: { type: Number, default: 0.1 },
    qrMode: {
      type: String,
      enum: ["off", "upi", "invoice_details", "google_review", "whatsapp"],
      default: "off",
    },
    qrLink: { type: String, default: "", trim: true },
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
});

const CompanyModel = mongoose.model("Company", companySchema);

export default CompanyModel;
