import { onCall, HttpsError } from "firebase-functions/v2/https";

import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

if (!getApps().length) {
  initializeApp();
}


export const deleteScrapbookBook = onCall(
  async (request) => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Authentication is required."
      );
    }

    const { bookId, expectedTitle } = request.data ?? {};

    if (
      typeof bookId !== "string" ||
      !/^[A-Za-z0-9]{1,128}$/.test(bookId) ||
      typeof expectedTitle !== "string"
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Invalid deletion request."
      );
    }

    const db = getFirestore();

    const bookRef = db
      .collection("scrapbookBooks")
      .doc(bookId);

    const snapshot = await bookRef.get();

    if (!snapshot.exists) {
      throw new HttpsError(
        "not-found",
        "Book not found."
      );
    }

    if (snapshot.get("title") !== expectedTitle) {
      throw new HttpsError(
        "failed-precondition",
        "The book title has changed."
      );
    }

    try {
      // Delete all uploaded media belonging to the book.
      await getStorage().bucket().deleteFiles({
        prefix: `scrapbooks/${bookId}/`,
      });

      // Delete book and nested Firestore documents.
      await db.recursiveDelete(bookRef);

      return { success: true };
    } catch (error) {
      console.error("Delete failed:", bookId, error);

      throw new HttpsError(
        "internal",
        "Book deletion failed."
      );
    }
  }
);