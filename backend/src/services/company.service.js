import mongoose from "mongoose";
import CompanyModel from "../model/companyModel.js";
import CustomerModel from "../model/customerModel.js";
import { logger } from "../utils/logger.js";

//create company
export const createCompany = async (data) => {
  logger.info("creating company details with data " + data);
  try {
    const comapany = await new CompanyModel(data).save();
    return comapany;
  } catch (err) {
    console.log(err);
  }
};

export const getCompanyByTenantId = async (userId) => {
  logger.info("Get company details with tenant id " + userId);
  return await CompanyModel.findOne({ userId: userId })
    .populate("address")
    .populate("bank");
};

export const updateCompanyDetails = async (data) => {
  logger.info("updating company details with data" + data);
  const company = await CompanyModel.findOneAndUpdate(
    { userId: data.userId },
    data,
    { new: true },
  )
    .populate("address")
    .populate("bank");
  // await sendCompanyEvent("company.updated", company.toObject());
  return company;
};

//customer services
export const createCustomerData = async (data, companyId, userId) => {
  logger.info("Adding customer data", data);
  const { address = "", name = "", phone = "", pan = "" } = data;
  if (!phone?.trim()) return;
  const normalizedPan = pan?.trim().toUpperCase() || "";
  const formatName = (str = "") =>
    str
      .trim()
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  const customerName = formatName(name);
  const existingCustomer = await CustomerModel.findOne({
    companyId,
    userId,
    customerPhone: phone.trim(),
  });
  if (!existingCustomer) {
    await CustomerModel.create({
      customerName,
      customerPhone: phone.trim(),
      customerAddress: address.trim(),
      ...(normalizedPan ? { customerPan: normalizedPan } : {}),
      companyId,
      userId,
    });
  } else {
    // e.g. a contact imported from the phone has no address yet: fill it in from this invoice
    const updates = {};
    if (!existingCustomer.customerAddress?.trim() && address.trim())
      updates.customerAddress = address.trim();
    if (!existingCustomer.customerName?.trim() && customerName)
      updates.customerName = customerName;
    if (normalizedPan && existingCustomer.customerPan !== normalizedPan)
      updates.customerPan = normalizedPan;
    if (Object.keys(updates).length)
      await CustomerModel.updateOne({ _id: existingCustomer._id }, { $set: updates });
  }
};

export const getCustomerByTenantId = async (userId) => {
  logger.info("Get company details with tenant id " + userId);
  
  return await CustomerModel.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(userId) } },    
    {
      $group: {
        _id: { 
          customerName: "$customerName", 
          customerPhone: "$customerPhone" 
        },
        doc: { $first: "$$ROOT" } 
      }
    },
    {
      $replaceRoot: {
        newRoot: {
          $mergeObjects: [
            "$doc",
            { customerName: "$_id.customerName", customerPhone: "$_id.customerPhone" }
          ]
        }
      }
    },
    
    {
      $project: {
        userId: 0,
        companyId: 0
      }
    }
  ]);
};


// ── Bulk import (phone contacts) ───────────────────────────────────────────────
const toTenDigits = (p = "") => String(p).replace(/\D/g, "").slice(-10);
const isIndianMobile = (p) => /^[6-9]\d{9}$/.test(p);
const titleCase = (str = "") =>
  str.trim().toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export const importCustomersService = async (userId, contacts = []) => {
  const company = await CompanyModel.findOne({ userId });
  if (!company) throw new Error("Company not found for user " + userId);

  const existing = await CustomerModel.find(
    { userId, companyId: company._id },
    "customerPhone",
  ).lean();
  const have = new Set(existing.map((c) => toTenDigits(c.customerPhone)));

  const docs = [];
  let duplicates = 0;
  let invalid = 0;

  for (const c of contacts) {
    const phone = toTenDigits(c?.phone);
    if (!isIndianMobile(phone)) {
      invalid++;
      continue;
    }
    if (have.has(phone)) {
      duplicates++;
      continue;
    }
    have.add(phone);
    docs.push({
      customerName: titleCase(c?.name || ""),
      customerPhone: phone,
      customerAddress: "",
      source: "import",
      companyId: company._id,
      userId,
    });
  }

  if (docs.length) await CustomerModel.insertMany(docs);
  return { imported: docs.length, duplicates, invalid };
};

export const setCustomerOptOutService = async (userId, customerId, optOut) => {
  return await CustomerModel.findOneAndUpdate(
    { _id: customerId, userId },
    { $set: { optOut: !!optOut } },
    { new: true },
  );
};
