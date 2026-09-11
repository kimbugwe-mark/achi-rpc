export function getIframe(url: string): Promise<Window> {
  let iframe = document.createElement("iframe");
  iframe.sandbox.add("allow-same-origin", "allow-scripts");
  iframe.src = url;
  document.body.append(iframe);
  return new Promise((resolve, reject) => {
    iframe.onload = () => {
      if (iframe.contentWindow) {
        resolve(iframe.contentWindow);
      } else {
        reject(new Error("Failed to get iframe contentWindow"));
      }
    };
    iframe.onerror = (e) => {
      console.log(e);
      reject(new Error(`Failed to load iframe: ${url}`));
    };
  });
}
