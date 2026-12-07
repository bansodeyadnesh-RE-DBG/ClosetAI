import { compressImage } from '../lib/compressImage';
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import OutfitGenerator from "./OutfitGenerator";
import BottomNav from "./BottomNav";
import ProfileTab from "./ProfileTab";
import InboxDrawer from "./InboxDrawer";
import CameraModal from "./CameraModal";
import { fetchLiveWeather } from "../lib/getWeather";
import { useSwipeTabs } from "../hooks/useSwipeTabs";

const categories = [
  { value: "tshirt", label: "T-Shirt" },
  { value: "shirt", label: "Shirt" },
  { value: "hoodie", label: "Hoodie" },
  { value: "sweater", label: "Sweater" },
  { value: "jacket", label: "Jacket" },
  { value: "jeans", label: "Jeans" },
  { value: "trousers", label: "Trousers" },
  { value: "shorts", label: "Shorts" },
  { value: "skirt", label: "Skirt" },
  { value: "dress", label: "Dress" },
  { value: "shoes", label: "Shoes" },
  { value: "accessories", label: "Accessories" },
  { value: "other", label: "Other" },
];

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_RAW_SIZE_MB = 10;
const MAX_RAW_SIZE_BYTES = MAX_RAW_SIZE_MB * 1024 * 1024;
const DOCK_TABS = ["add", "wardrobe", "profile"];

function Wardrobe({ user }) {
  const [items, setItems] = useState([]);
  const [avatarUrl, setAvatarUrl] = useState(
    user?.user_metadata?.avatar_url || ""
  );
  const [activeTab, setActiveTab] = useState("wardrobe");
  const [expandedCardId, setExpandedCardId] = useState(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const lastClosetTapRef = useRef(0);
  const refreshMessageTimeoutRef = useRef(null);
  const { swipeHandlers, trackStyle } = useSwipeTabs({
    tabs: DOCK_TABS,
    activeTab,
    onChangeTab: (nextTab) => {
      setActiveTab(nextTab);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    disabled: isInboxOpen || isCameraOpen,
  });
  const [hasUnread, setHasUnread] = useState(false);
  const isInboxOpenRef = useRef(isInboxOpen);
  const [pendingShare, setPendingShare] = useState(null);
  const [theme, setTheme] = useState(
    () => localStorage.getItem("closetai-theme") || "dark"
  );
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [name, setName] = useState("");
  const [category, setCategory] = useState("tshirt");
  const [color, setColor] = useState("");
  const [pattern, setPattern] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState(null);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [weather, setWeather] = useState(null);
  const [loadingWeather, setLoadingWeather] = useState(false);

  const handleLoadWeather = useCallback(async () => {
    setLoadingWeather(true);
    try {
      const data = await fetchLiveWeather();
      setWeather(data);
    } finally {
      setLoadingWeather(false);
    }
  }, []);

  useEffect(() => {
    void handleLoadWeather();
  }, [handleLoadWeather]);

  useEffect(() => {
    return () => clearTimeout(refreshMessageTimeoutRef.current);
  }, []);

  useEffect(() => {
    isInboxOpenRef.current = isInboxOpen;
    if (isInboxOpen) setHasUnread(false);
  }, [isInboxOpen]);

  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`inbox-unread:${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          if (
            payload.new.sender_id !== user.id &&
            !isInboxOpenRef.current
          ) {
            setHasUnread(true);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("closetai-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (!expandedCardId) return;

    const handleOutsideClick = (event) => {
      if (!event.target.closest(".clothing-card")) {
        setExpandedCardId(null);
      }
    };

    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, [expandedCardId]);

  function toggleTheme() {
    setTheme((previousTheme) =>
      previousTheme === "light" ? "dark" : "light"
    );
  }

  async function loadItems() {
    setLoading(true);
    setError("");

    try {
      const { data, error } = await supabase
        .from("clothing_items")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const itemsWithImages = await Promise.all(
        (data || []).map(async (item) => {
          if (!item.image_path) {
            return { ...item, imageUrl: null };
          }

          const { data: imageData, error: imageError } =
            await supabase.storage
              .from("wardrobe-images")
              .createSignedUrl(item.image_path, 3600);

          if (imageError) {
            console.error("Image URL error:", imageError);
            return { ...item, imageUrl: null };
          }

          return {
            ...item,
            imageUrl: imageData.signedUrl,
          };
        })
      );

      setItems(itemsWithImages);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setLoading(false);
    }
  }

  const handleSmartRefresh = async () => {
    if (isRefreshing) return;

    clearTimeout(refreshMessageTimeoutRef.current);
    setIsRefreshing(true);
    setRefreshMessage("Refreshing...");
    if (navigator.vibrate) navigator.vibrate(15);
    window.scrollTo({ top: 0, behavior: "smooth" });

    const minSpin = new Promise((resolve) => setTimeout(resolve, 550));

    try {
      const [itemsResult, weatherResult] = await Promise.allSettled([
        loadItems(),
        handleLoadWeather(),
        minSpin,
      ]);
      const itemsRefreshed =
        itemsResult.status === "fulfilled" && itemsResult.value;
      const weatherRefreshed = weatherResult.status === "fulfilled";

      if (!weatherRefreshed) {
        const reason = weatherResult.reason;
        const detail =
          reason instanceof Error ? reason.message : String(reason);
        setError((previousError) =>
          previousError || `Weather refresh failed: ${detail}`
        );
      }

      setRefreshMessage(
        itemsRefreshed && weatherRefreshed ? "Up to date" : "Refresh failed"
      );
    } finally {
      setIsRefreshing(false);
      refreshMessageTimeoutRef.current = setTimeout(
        () => setRefreshMessage(""),
        1400
      );
    }
  };

  const handleClosetTabTap = () => {
    const now = Date.now();
    const isDoubleTap = now - lastClosetTapRef.current < 320;
    lastClosetTapRef.current = now;

    if (isDoubleTap) {
      lastClosetTapRef.current = 0;
      setActiveTab("wardrobe");
      void handleSmartRefresh();
      return;
    }

    setActiveTab("wardrobe");
  };

  useEffect(() => {
    loadItems();
  }, [user.id]);

  async function handleAnalyzeImage(selectedFile) {
    if (!selectedFile) return;

    setAnalyzing(true);
    setError("");
    setMessage("");

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:8000";
      const response = await fetch(`${apiUrl}/api/analyze-clothing`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || "AI analysis failed.");
      }

      const data = await response.json();

      // Auto-fill form fields (you can still edit them before saving)
      if (!name.trim()) setName(data.suggested_name);
      setCategory(data.category);
      setColor(data.color);
      setPattern(data.pattern);
      if (!notes.trim() && data.notes) setNotes(data.notes);

      setMessage(
        `AI detected: ${data.color} ${data.pattern} ${data.category} (${Math.round(
          data.category_confidence * 100
        )}% confidence). Review and save.`
      );
    } catch (err) {
      setError(`Auto-detect unavailable: ${err.message}`);
    } finally {
      setAnalyzing(false);
    }
  }

  async function processSelectedFile(rawFile) {
    if (!rawFile) {
      setFile(null);
      return;
    }

    if (rawFile.size > MAX_RAW_SIZE_BYTES) {
      setFile(null);
      setError(`Image is too large. Maximum size is ${MAX_RAW_SIZE_MB} MB.`);
      return;
    }

    setError("");

    try {
      const compressed = await compressImage(rawFile);
      setFile(compressed);
      if (!editingItem) {
        await handleAnalyzeImage(compressed);
      }
    } catch {
      if (rawFile.size > MAX_FILE_SIZE) {
        setFile(null);
        setError("Could not compress this image. Please try a smaller photo.");
        return;
      }

      setFile(rawFile);
      if (!editingItem) {
        await handleAnalyzeImage(rawFile);
      }
    }
  }

  async function handleFileChange(event) {
    await processSelectedFile(event.target.files?.[0] || null);
  }

  async function handleUpload(event) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!name.trim()) {
      setError("Please enter a clothing item name.");
      return;
    }

    // A new item requires an image. An existing item does not.
    if (!editingItem && !file) {
      setError("Please select a clothing image.");
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (file && !allowedTypes.includes(file.type)) {
      setError("Only JPG, PNG and WebP images are allowed.");
      return;
    }

    if (file && file.size > MAX_FILE_SIZE) {
      setError("Image size must be 5 MB or less.");
      return;
    }

    setUploading(true);

    let newImagePath = null;

    try {
      // Upload a replacement image only if the user selected one.
      if (file) {
        const extension = {
          "image/jpeg": "jpg",
          "image/png": "png",
          "image/webp": "webp",
        }[file.type];

        newImagePath = `${user.id}/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("wardrobe-images")
          .upload(newImagePath, file, {
            contentType: file.type,
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) throw uploadError;
      }

      if (editingItem) {
        const updateData = {
          name: name.trim(),
          category,
          color: color.trim() || null,
          pattern: pattern.trim() || null,
          notes: notes.trim() || null,
          updated_at: new Date().toISOString(),
        };

        // Preserve the old image unless a replacement was uploaded.
        if (newImagePath) {
          updateData.image_path = newImagePath;
        }

        const { error: updateError } = await supabase
          .from("clothing_items")
          .update(updateData)
          .eq("id", editingItem.id);

        if (updateError) throw updateError;

        // Remove the old image only after the database update succeeds.
        if (newImagePath && editingItem.image_path) {
          const { error: oldImageError } = await supabase.storage
            .from("wardrobe-images")
            .remove([editingItem.image_path]);

          if (oldImageError) {
            console.error("Old image cleanup failed:", oldImageError);
            setMessage(
              "Item updated, but its old image could not be removed."
            );
          }
        }

        if (!message) {
          setMessage("Clothing item updated successfully!");
        }
      } else {
        const { error: insertError } = await supabase
          .from("clothing_items")
          .insert({
            user_id: user.id,
            name: name.trim(),
            category,
            color: color.trim() || null,
            pattern: pattern.trim() || null,
            notes: notes.trim() || null,
            image_path: newImagePath,
          });

        if (insertError) throw insertError;

        setMessage("Clothing item added successfully!");
      }

      setActiveTab("wardrobe");
      setName("");
      setCategory("tshirt");
      setColor("");
      setPattern("");
      setNotes("");
      setFile(null);
      setEditingItem(null);

      const fileInput = document.getElementById("clothing-image");
      if (fileInput) fileInput.value = "";

      await loadItems();
    } catch (err) {
      // Remove a newly uploaded image if saving its record failed.
      if (newImagePath) {
        const { error: cleanupError } = await supabase.storage
          .from("wardrobe-images")
          .remove([newImagePath]);

        if (cleanupError) {
          console.error("Image cleanup failed:", cleanupError);
        }
      }

      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  function handleEdit(item) {
    setActiveTab("add");
    setEditingItem(item);

    setName(item.name);
    setCategory(item.category);
    setColor(item.color || "");
    setPattern(item.pattern || "");
    setNotes(item.notes || "");
    setFile(null);

    setError("");
    setMessage("");

    const fileInput = document.getElementById("clothing-image");
    if (fileInput) fileInput.value = "";

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  function cancelEdit() {
    setActiveTab("wardrobe");
    setEditingItem(null);
    setName("");
    setCategory("tshirt");
    setColor("");
    setPattern("");
    setNotes("");
    setFile(null);
    setError("");
    setMessage("");

    const fileInput = document.getElementById("clothing-image");
    if (fileInput) fileInput.value = "";
  }

  async function handleDelete(item) {
    const confirmed = window.confirm(
      `Delete "${item.name}" from your wardrobe?`
    );

    if (!confirmed) return;

    setDeletingId(item.id);
    setError("");
    setMessage("");

    try {
      // Delete the database record first
      const { error: deleteError } = await supabase
        .from("clothing_items")
        .delete()
        .eq("id", item.id);

      if (deleteError) throw deleteError;

      // Then remove its stored image
      if (item.image_path) {
        const { error: imageDeleteError } = await supabase.storage
          .from("wardrobe-images")
          .remove([item.image_path]);

        if (imageDeleteError) {
          console.error("Image removal failed:", imageDeleteError);
          setMessage(
            "Item deleted, but its image could not be removed. It may need cleanup."
          );
        } else {
          setMessage("Clothing item deleted successfully.");
        }
      } else {
        setMessage("Clothing item deleted successfully.");
      }

      await loadItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  const filteredItems = items.filter((item) => {
    const query = searchQuery.trim().toLowerCase();

    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      (item.color || "").toLowerCase().includes(query) ||
      (item.pattern || "").toLowerCase().includes(query);

    const matchesCategory =
      categoryFilter === "all" ||
      item.category === categoryFilter;

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="wardrobe-page">
      <header className="top-bar-minimal">
        <div className="top-bar-left">
          <button
            type="button"
            className="inbox-trigger-btn"
            onClick={() => setIsInboxOpen(true)}
            aria-label={
              hasUnread ? "Open inbox (new messages)" : "Open inbox"
            }
            title="Inbox & Friends"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            {hasUnread && (
              <span className="inbox-unread-dot" aria-hidden="true" />
            )}
          </button>
          <h1>
            {activeTab === "wardrobe" && "My Wardrobe"}
            {activeTab === "add" &&
              (editingItem ? "Edit Item" : "Add to Wardrobe")}
            {activeTab === "profile" && "Profile"}
          </h1>
        </div>

        <div className="top-bar-center">
          {activeTab === "wardrobe" && (
            <div className={`top-search-box ${isSearchOpen ? "expanded" : ""}`}>
              {!isSearchOpen ? (
                <button
                  type="button"
                  className="search-trigger-btn"
                  onClick={() => setIsSearchOpen(true)}
                  aria-label="Open search"
                  title="Search wardrobe"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </button>
              ) : (
                <div className="search-input-wrap">
                  <svg
                    className="search-inner-icon"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    type="text"
                    placeholder="Search name, colour, pattern..."
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    autoFocus
                  />
                  <button
                    type="button"
                    className="search-close-btn"
                    onClick={() => {
                      setSearchQuery("");
                      setIsSearchOpen(false);
                    }}
                    aria-label="Close search"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="top-bar-right">
          {activeTab === "wardrobe" && (
            <span className="count-pill">{items.length} items</span>
          )}
        </div>
      </header>

      {activeTab !== "add" && error && (
        <div className="error-message">{error}</div>
      )}
      {activeTab !== "add" && message && (
        <div className="success-message">{message}</div>
      )}

      <main className="swipe-viewport" {...swipeHandlers}>
        <div className="swipe-track" style={trackStyle}>
          <section className="swipe-pane">
            <section className="upload-section">
          <h2>
            {editingItem ? "Edit clothing item" : "Add a clothing item"}
          </h2>

          <p>
            {editingItem
              ? "Update the details or replace the clothing photo."
              : "Upload a clear photo and add a few details."}
          </p>

          <form onSubmit={handleUpload} className="upload-form">
            <div className="form-group">
              <label>Item name *</label>
              <input
                type="text"
                placeholder="e.g. Black oversized T-shirt"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Category *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categories.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Main colour</label>
                <input
                  type="text"
                  placeholder="e.g. Black"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Pattern</label>
              <input
                type="text"
                placeholder="e.g. Plain, striped, checked"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Notes</label>
              <textarea
                placeholder="Optional details..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
              />
            </div>

            <div className="form-group">
              <label>Clothing image *</label>
              <div className="image-input-row">
                <input
                  id="clothing-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  required={!editingItem && !file}
                />
                <button
                  type="button"
                  className="take-photo-btn"
                  onClick={() => setIsCameraOpen(true)}
                >
                  📷 Take Photo
                </button>
              </div>
              <small>
                JPG, PNG or WebP. Maximum size: 10 MB (auto-compressed).
              </small>
            </div>

            {file && (
              <p className="selected-file">Selected: {file.name}</p>
            )}

            {error && <div className="error-message">{error}</div>}
            {message && <div className="success-message">{message}</div>}

            <button
              type="submit"
              className="primary-button"
              disabled={uploading || analyzing}
            >
              {analyzing
                ? "Analyzing image with AI..."
                : uploading
                  ? "Please wait..."
                  : editingItem
                    ? "Save changes"
                    : "Add to my wardrobe"}
            </button>

            {editingItem && (
              <button
                type="button"
                className="cancel-button"
                onClick={cancelEdit}
              >
                Cancel editing
              </button>
            )}
          </form>
            </section>
          </section>

          <section className="swipe-pane">
          {loading ? (
            <p className="empty-message">Loading your wardrobe...</p>
          ) : items.length === 0 ? (
            <div className="empty-state">
              <div className="empty-symbol">🧥</div>
              <h3>Looks very empty here</h3>
              <p>
                Your digital closet doesn’t have any pieces yet. Add your first
                outfit item to get started.
              </p>
              <button
                type="button"
                className="primary-button"
                style={{ maxWidth: "220px", marginTop: "14px" }}
                onClick={() => setActiveTab("add")}
              >
                + Add First Item
              </button>
            </div>
          ) : (
            <>
              <section className="collection-section">
                <div className="section-title">
                  <div>
                    <p className="eyebrow">YOUR CLOTHES</p>
                    <h2>Wardrobe collection</h2>
                  </div>
                </div>

                <div className="wardrobe-filters">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="all">All categories</option>

                    {categories.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredItems.length === 0 ? (
                  <div className="empty-state">
                    <h3>No matching clothes found</h3>
                    <p>Try changing your search or category filter.</p>
                  </div>
                ) : (
                  <div className="clothing-grid">
                    {filteredItems.map((item) => (
                      <article
                        key={item.id}
                        className={`clothing-card ${
                          expandedCardId === item.id ? "is-expanded" : ""
                        }`}
                        onClick={(event) => {
                          if (event.target.closest("button")) return;
                          setExpandedCardId((previousId) =>
                            previousId === item.id ? null : item.id
                          );
                        }}
                      >
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="clothing-image"
                          />
                        ) : (
                          <div className="image-placeholder">
                            Image unavailable
                          </div>
                        )}

                        <div className="clothing-details">
                          <h3>{item.name}</h3>
                          <span className="category-tag">
                            {categories.find(
                              (c) => c.value === item.category
                            )?.label || item.category}
                          </span>

                          {item.color && <p>Colour: {item.color}</p>}
                          {item.pattern && <p>Pattern: {item.pattern}</p>}
                          {item.notes && <p>{item.notes}</p>}

                          <button
                            type="button"
                            className="share-button"
                            onClick={() => {
                              setPendingShare({
                                title: item.name,
                                caption: `Thoughts on this ${item.category || "piece"}?`,
                                items: [item],
                              });
                              setIsInboxOpen(true);
                            }}
                          >
                            Share to Chat
                          </button>

                          <button
                            className="edit-button"
                            onClick={() => handleEdit(item)}
                          >
                            Edit item
                          </button>

                          <button
                            className="delete-button"
                            onClick={() => handleDelete(item)}
                            disabled={deletingId === item.id}
                          >
                            {deletingId === item.id
                              ? "Deleting..."
                              : "Delete item"}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <OutfitGenerator
                key={user?.id || "anonymous"}
                userId={user?.id}
                items={items}
                weather={weather}
                loadingWeather={loadingWeather}
                onLoadWeather={handleLoadWeather}
                onShareOutfit={(outfit, index) => {
                  const title = outfit.isManual
                    ? outfit.title
                    : `Outfit #${index + 1}`;
                  setPendingShare({
                    title,
                    caption: outfit.isManual
                      ? `Fit Check — ${title}. Thoughts?`
                      : `Fit Check — ${title} (${outfit.score}% match). Thoughts?`,
                    items: outfit.items,
                  });
                  setIsInboxOpen(true);
                }}
              />
            </>
          )}
          </section>

          <section className="swipe-pane">
            <ProfileTab
              user={user}
              items={items}
              theme={theme}
              onToggleTheme={toggleTheme}
              onLogout={() => supabase.auth.signOut()}
              onAvatarChange={setAvatarUrl}
            />
          </section>
        </div>
      </main>

      <CameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={processSelectedFile}
      />

      <InboxDrawer
        isOpen={isInboxOpen}
        onClose={() => setIsInboxOpen(false)}
        user={user}
        items={items}
        pendingShare={pendingShare}
        onClearPendingShare={() => setPendingShare(null)}
      />

      <BottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        userEmail={user?.email}
        userName={
          user?.user_metadata?.full_name ||
          user?.user_metadata?.display_name
        }
        avatarUrl={avatarUrl}
        onClosetTabTap={handleClosetTabTap}
        isRefreshing={isRefreshing}
        refreshMessage={refreshMessage}
      />
    </div>
  );
}

export default Wardrobe;
