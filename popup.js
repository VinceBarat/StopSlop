document.addEventListener("DOMContentLoaded", function() {
  console.log("[StopSlop Popup] Loaded");

  var DESCS = [
    { title: "Off", text: "Promoted posts are still removed. AI detection is inactive.", cls: "active-0" },
    { title: "Flag", text: "Posts are highlighted by AI likelihood: light red (<50%) to vivid red (>50%). Nothing is hidden.", cls: "active-1" },
    { title: "Filter", text: "Posts with >50% AI suspicion are hidden. Posts <50% are highlighted in red.", cls: "active-2" },
    { title: "Strict", text: "All posts with >25% AI suspicion are hidden entirely.", cls: "active-3" },
  ];

  var slider = document.getElementById("sensitivity");
  var sensVal = document.getElementById("sens-val");
  var sensDesc = document.getElementById("sens-desc");
  var apiKeyInput = document.getElementById("apiKey");
  var saveBtn = document.getElementById("saveKey");
  var apiStatus = document.getElementById("apiStatus");

  console.log("[StopSlop Popup] Elements found:", {
    slider: !!slider,
    apiKeyInput: !!apiKeyInput,
    saveBtn: !!saveBtn
  });

  // Load saved settings
  chrome.storage.local.get({ sensitivity: 0, apiKey: "" }, function(data) {
    if (chrome.runtime.lastError) {
      console.error("[StopSlop Popup] Load error:", chrome.runtime.lastError);
      return;
    }
    console.log("[StopSlop Popup] Settings loaded, key length:", (data.apiKey || "").length);

    slider.value = data.sensitivity;
    updateSliderUI(data.sensitivity);

    if (data.apiKey) {
      // Don't put the key back in the input — just show status
      var masked = data.apiKey.slice(0, 12) + "..." + data.apiKey.slice(-4);
      apiKeyInput.placeholder = masked;
      apiStatus.innerHTML = '<span class="dot dot-ok"></span><span>Key configured</span>';
    }
  });

  // Sensitivity slider
  slider.addEventListener("input", function() {
    var val = parseInt(slider.value);
    updateSliderUI(val);
    chrome.storage.local.set({ sensitivity: val });
  });

  function updateSliderUI(val) {
    sensVal.textContent = val;
    var d = DESCS[val];
    sensDesc.className = "sens-desc " + d.cls;
    sensDesc.innerHTML = "<strong>" + d.title + "</strong>" + d.text;
  }

  // API Key save
  saveBtn.addEventListener("click", function() {
    var key = apiKeyInput.value.trim();
    console.log("[StopSlop Popup] Save clicked, key length:", key.length, "starts:", key.slice(0, 10));

    if (!key) {
      apiStatus.innerHTML = '<span class="dot dot-missing"></span><span>Please enter a key</span>';
      return;
    }

    if (!key.startsWith("sk-ant-")) {
      apiStatus.innerHTML = '<span class="dot dot-missing"></span><span>Key should start with sk-ant-</span>';
      return;
    }

    apiStatus.innerHTML = '<span class="dot dot-missing"></span><span>Saving...</span>';
    chrome.storage.local.set({ apiKey: key }, function() {
      if (chrome.runtime.lastError) {
        console.error("[StopSlop Popup] Save error:", chrome.runtime.lastError);
        apiStatus.innerHTML = '<span class="dot dot-missing"></span><span>Error saving</span>';
        return;
      }
      console.log("[StopSlop Popup] Key saved successfully");
      var masked = key.slice(0, 12) + "..." + key.slice(-4);
      apiKeyInput.value = "";
      apiKeyInput.placeholder = masked;
      apiStatus.innerHTML = '<span class="dot dot-ok"></span><span>Key saved!</span>';
    });
  });

  // Session stats
  chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
    if (tabs[0] && tabs[0].url && tabs[0].url.indexOf("linkedin.com") !== -1) {
      chrome.tabs.sendMessage(tabs[0].id, { type: "GET_STATS" }, function(resp) {
        if (chrome.runtime.lastError) {
          console.log("[StopSlop Popup] Stats unavailable:", chrome.runtime.lastError.message);
          return;
        }
        if (resp) {
          document.getElementById("statScanned").textContent = resp.scanned || 0;
          document.getElementById("statFlagged").textContent = resp.flagged || 0;
          document.getElementById("statAds").textContent = resp.ads || 0;
        }
      });
    }
  });
});
