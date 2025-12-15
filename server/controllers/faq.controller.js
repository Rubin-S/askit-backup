import { FAQ } from "../models/user-model.js";
import Fuse from "fuse.js";

/* cached faqs - Consider moving to Redis or a proper cache library in future */
let cachedFAQs = {};

export async function loadCachedFAQs() {
  try {
    const all = await FAQ.find({ isAnswered: true });
    cachedFAQs = all.reduce((acc, faq) => {
      if (!acc[faq.userType]) acc[faq.userType] = [];
      acc[faq.userType].push(faq);
      return acc;
    }, {});
    // Cache loaded
  } catch (error) {
    // Failed to load FAQs cache
  }
}

// Initial load
loadCachedFAQs();

export const getFAQs = async (req, res) => {
  try {
    const { keyword, location, page = 1, limit = 4 } = req.query;
    const UserType = req.params.type;

    if (Object.keys(cachedFAQs).length === 0) {
      await loadCachedFAQs();
    }

    let allFAQs = Object.values(cachedFAQs).flat();
    if (UserType) {
      allFAQs = cachedFAQs[UserType] || [];
    }

    let filtered = allFAQs;

    if (location) {
      filtered = filtered.filter((faq) => faq.location === location);
    }

    if (keyword) {
      const fuse = new Fuse(filtered, {
        keys: ["question", "answer"],
        threshold: 0.4,
      });
      const results = fuse.search(keyword).map((r) => r.item);
      const paginated = results.slice((page - 1) * limit, page * limit);
      return res.json({
        resultType: "fuzzy",
        total: results.length,
        data: paginated,
      });
    }

    const paginated = filtered.slice((page - 1) * limit, page * limit);
    res.json({ resultType: "exact", total: filtered.length, data: paginated });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Internal Server Error", error: error.message });
  }
};

export const askQuestion = async (req, res) => {
  try {
    const { name, email, question, userType } = req.body;
    if (!name || !email || !question || !userType) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    const newFAQ = new FAQ({
      userName: name,
      userEmail: email,
      question: question,
      userType: userType,
    });
    await newFAQ.save();

    // Invalidate or update cache logic could go here

    res.status(201).json({
      message: "Question submitted.",
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Internal Server Error", error: error.message });
  }
};
