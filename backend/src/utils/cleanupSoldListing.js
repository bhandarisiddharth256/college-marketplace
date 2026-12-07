import CartItem from "../models/CartItem.model.js";
import WishlistItem from "../models/WishlistItem.model.js";

const cleanupSoldListing = async (listingId) => {
  await Promise.all([
    CartItem.deleteMany({ listing: listingId }),
    WishlistItem.deleteMany({ listing: listingId }),
  ]);
};

export default cleanupSoldListing;
