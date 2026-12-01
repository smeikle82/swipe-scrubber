//Add Toolbar button for "Keep Action"

export const INJECTOR_STYLE=`

.data-swipescrubber-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.data-swipescrubber-btn {
 width: 26px;
  height: 26px;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: var(--lumiverse-text-dim, rgba(230, 230, 240, 0.55));
  cursor: pointer;
  display: inline-flex;  
  align-items: center;
  justify-content: center;
  position: relative;  
  background: var(--lumiverse-fill-subtle, rgba(255, 255, 255, 0.08));    
}

:root:not([style*="--swipescrubber-busy: 1"]) 
  .data-swipescrubber-btn:not([style*="--swipescrubber-off: 1"]):hover { 
  background: var(--lumiverse-fill-subtle, rgba(255, 255, 255, 0.15)) !important;
  color: var(--lumiverse-text, inherit) !important;
}

.data-swipescrubber-btn[style*="--swipescrubber-off: 1"],
:root[style*="--swipescrubber-busy: 1"] .data-swipescrubber-btn {  
  opacity: 0.5 !important;
  cursor: not-allowed !important;
  pointer-events: none !important;
}

button[data-swipescrubber-btn] .swipescrubber-btn-icon {
    
}

.data-swipescrubber-btn .swipescrubber-btn-icon {
    background: transparent;  
    position: absolute;
    inset: 0; /* top:0; right:0; bottom:0; left:0 */
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
}


.data-swipescrubber-btn .swipescrubber-btn-icon-ready {        
    opacity: calc(1 - var(--swipescrubber-busy, 0)) !important;
}

.data-swipescrubber-btn .swipescrubber-btn-icon-busy {	    	
    opacity: var(--swipescrubber-busy, 0);
}

`;

//Based on mousepad's "Hone" CSS, used with permission
export const TOGGLESWITCH_STYLE = `
.swipescrubber-toggle {
  position: relative;
  width: 36px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 10px;
  background: var(--lumiverse-border);
  border: 1px solid var(--lumiverse-border);
  cursor: pointer;
  box-sizing: border-box;
  transition: background var(--lumiverse-transition-fast, 150ms),
              border-color var(--lumiverse-transition-fast, 150ms);
}

.swipescrubber-toggle.--scrubber-on {
  background: var(--lumiverse-primary, #4a90e2);
  border-color: var(--lumiverse-primary, #4a90e2);
}

.swipescrubber-toggle::after {
  content: '';
  position: absolute;
  top: 1px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: white;
  transition: transform var(--lumiverse-transition-fast, 150ms);
}

.swipescrubber-toggle.--scrubber-on::after {
  transform: translateX(16px);
}

.swipescrubber-toggle.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
`;

export const SETTINGS_STYLE = `
.swipescrubber-settings-tracker-actions { display: flex; gap: 8px; flex-wrap: wrap; margin: 8px 0; }
.swipescrubber-settings-tracker-actions button { padding: 6px 11px; border-radius: 6px; border: 1px solid var(--lumiverse-border, #777); background: var(--lumiverse-fill-subtle, #242424); color: inherit; cursor: pointer; }
.swipescrubber-settings-tracker-actions button:disabled { opacity: .4; cursor: not-allowed; }
.swipescrubber-settings-tracker-child.hidden-child { display: none; }

.swipescrubber-settings-panel {
    display: flex;
    flex-direction: column;    
    max-width: 30%;
}
.swipescrubber-settings-row {
    margin-bottom: 5px;
    display: flex;
    align-items: center;
    justify-content: space-between
}

.swipesrubber-settings-row-label {
    flex-shrink:0;    
    padding: 5px;
}

.swipescrubber-textbox {
    appearance: none;
    -webkit-appearance: none;
    -moz-appearance: none;
    border-radius: var(--lumiverse-radius, 4px);
    border: 1px solid var(--lumiverse-border);
    background: var(--lumiverse-bg, transparent);
    color: var(--lumiverse-text, #222);     
  
    box-sizing: border-box;    

    padding: 4px 6px;
    margin: 0;

    font-size: 13px;
    font-family: inherit;        
        
    outline: none;
    transition: border-color 120ms;
}

.swipescrubber-input:focus {
    border-color: var(--lumiverse-primary, #4a90e2);
}
    
}
.swipescrubber-settings-textBox {    
    
}

.swipescrubber-settings-numberBox {    
    width: fit-content;       
    min-width: 40px;
    max-width: 8ch;
    text-align: right;
}

.removed-from-autodelay-child{
    overflow: hidden;
}

.swipescrubber-settings-autodelay-child {
    height: auto;
    opacity: 1;
    pointer-events: auto;
    transition: height 150ms ease, opacity 120ms ease;
}

.swipescrubber-settings-autodelay-child.hidden-child {        
    height: 0;
    opacity: 0;
    pointer-events: none;    
}

.swipescrubber-setting-debug-child {

}

.swipescrubber-setting-debug-child.hidden-child {        
    height: 0;
    opacity: 0;
    pointer-events: none;    
}

`;