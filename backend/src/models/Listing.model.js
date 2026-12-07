import mongoose from "mongoose";

const listingSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
    },

    price: {
      type: Number,
      required: true,
    },

    category: {
      type: String,
      enum: ["books", "electronics", "furniture", "others"],
      required: true,
    },

    condition: {
      type: String,
      enum: ["new", "like-new", "used" , "old"],
      required: true,
    },

    images: [
      {
        type: String, // later: Cloudinary URLs
      },
    ],

    status: {
      type: String,
      enum: ["available", "sold"],
      default: "available",
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

listingSchema.index({ status: 1 });
listingSchema.index({ category: 1 });
listingSchema.index({ price: 1 });
listingSchema.index({ owner: 1 });
listingSchema.index({ status: 1, isDeleted: 1, createdAt: -1 });
listingSchema.index({ status: 1, isDeleted: 1, category: 1, createdAt: -1 });
listingSchema.index({ owner: 1, isDeleted: 1, createdAt: -1 });

const Listing = mongoose.model("Listing", listingSchema);

export default Listing;
