(() => {
  function init() {
    const input = document.getElementById("palette-image");
    const button = document.getElementById("make-palette");

    // mdBook loads this script on pages that may not contain the palette tool.
    if (!input || !button) return;

    const COLOR_COUNT = 16;
    const SAMPLE_STEP = 4; // Sample every 4th pixel in each direction.

    button.addEventListener("click", async () => {
      const file = input.files?.[0];

      if (!file) {
        alert("Choose an image first.");
        return;
      }

      try {
        const image = await loadImage(file);
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;

        const context = canvas.getContext("2d", {
          willReadFrequently: true
        });

        if (!context) {
          throw new Error("Could not create a canvas context.");
        }

        context.drawImage(image, 0, 0);

        const { data, width, height } = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height
        );

        const pixels = [];

        for (let y = 0; y < height; y += SAMPLE_STEP) {
          for (let x = 0; x < width; x += SAMPLE_STEP) {
            const i = (y * width + x) * 4;
            const alpha = data[i + 3];

            // Ignore mostly transparent pixels.
            if (alpha >= 32) {
              pixels.push([data[i], data[i + 1], data[i + 2]]);
            }
          }
        }

        if (pixels.length === 0) {
          alert("No visible pixels found in that image.");
          return;
        }

        const colors = medianCut(pixels, COLOR_COUNT);
        const values = colors.flatMap(([r, g, b]) => [
          formatFloat(r / 255),
          formatFloat(g / 255),
          formatFloat(b / 255),
          "1"
        ]);

        const text =
          '[gd_resource type="ColorPalette" format=3]\n\n' +
          "[resource]\n" +
          `colors = PackedColorArray(${values.join(", ")})\n`;

        const baseName = file.name.replace(/\.[^.]+$/, "");
        download(text, `${baseName}-palette.tres`);
      } catch (error) {
        console.error("Palette generation failed:", error);
        alert("Could not process that image. Check the browser console for details.");
      }
    });
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();

      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };

      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Image loading failed."));
      };

      image.src = url;
    });
  }

  function medianCut(pixels, limit) {
    let boxes = [pixels];

    while (boxes.length < limit) {
      let splitIndex = -1;
      let splitChannel = 0;
      let widestRange = -1;

      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        if (box.length < 2) continue;

        for (let channel = 0; channel < 3; channel++) {
          let min = 255;
          let max = 0;

          for (const pixel of box) {
            const value = pixel[channel];
            if (value < min) min = value;
            if (value > max) max = value;
          }

          if (max - min > widestRange) {
            widestRange = max - min;
            splitIndex = i;
            splitChannel = channel;
          }
        }
      }

      if (splitIndex === -1) break;

      const box = boxes[splitIndex]
        .slice()
        .sort((a, b) => a[splitChannel] - b[splitChannel]);

      const middle = Math.floor(box.length / 2);

      boxes.splice(
        splitIndex,
        1,
        box.slice(0, middle),
        box.slice(middle)
      );
    }

    return boxes.map(box => {
      const sum = [0, 0, 0];

      for (const pixel of box) {
        sum[0] += pixel[0];
        sum[1] += pixel[1];
        sum[2] += pixel[2];
      }

      return sum.map(value => Math.round(value / box.length));
    });
  }

  function formatFloat(value) {
    return Number(value.toFixed(8)).toString();
  }

  function download(text, filename) {
    const blob = new Blob([text], {
      type: "text/plain;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    // Keep the URL alive briefly so the browser can start the download.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

