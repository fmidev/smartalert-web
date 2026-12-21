var DEBUG = false
var map
var markers = []
var polygons = []
var mapMarkers = L.layerGroup()
var mapPolygons = L.layerGroup()
var markerLocations = []
var xDisplacement = 0
var xDisplacementValue = 0
var languages = []
var events = []
var selectedEVENT = null
var translations = {}
var dayControll
var nameLayer
const squares = [];


// Remember previous state
var selectedLANGUAGE = localStorage.getItem('userLanguage') ? localStorage.getItem('userLanguage') : alertOptions.defaultLanguage
var selectedEVENT = localStorage.getItem('userEventType') ? localStorage.getItem('userEventType') : ''

var selectedDAY = alertOptions.allDayControl ? null
  : alertOptions.day0Control ? 0
    : alertOptions.day1Control ? 1
      : alertOptions.day2Control ? 2
        : alertOptions.day3Control ? 3
          : 4

function debug(str) {
  if (DEBUG) {
    try {
      console.log(str)
    } catch (e) { };
  }
}

function t(key) {
  if (translations[selectedLANGUAGE][key] != null) { return translations[selectedLANGUAGE][key] } else { return key }
}

Date.prototype.isBeforeDay = function (day) {
  var d = new Date()
  d.setDate(d.getDate() + day)
  d.setHours(23)
  d.setMinutes(59)
  d.setSeconds(59)
  d.setMilliseconds(999)

  debug(this + ' < ' + d)

  if (this.getTime() < d.getTime()) { return true } else { return false }
}

Date.prototype.isAfterDay = function (day) {
  var d = new Date()
  d.setDate(d.getDate() + day)
  d.setHours(0)
  d.setMinutes(0)
  d.setSeconds(0)
  d.setMilliseconds(0)

  debug('After check: ' + this + ' > ' + d)

  if (this.getTime() > d.getTime()) { return true } else { return false }
}

Date.prototype.dateDiff = function () {
  var date = this
  var now = new Date()
  var string = ''

  var diff = date - now
  var abs = Math.abs(date - now)
  var days = Math.floor(abs / 86400000)
  var hours = Math.floor(abs % 86400000 / 3600000)
  var minutes = Math.floor(abs % 86400000 % 3600000 / 60000)

  if (days == 1) { string = string + days + ' ' + t('day') + ' ' } else if (days > 1) { string = string + days + ' ' + t('days') + ' ' }

  if (hours == 1) { string = string + hours + ' ' + t('hour') + ' ' } else if (hours > 1) { string = string + hours + ' ' + t('hours') + ' ' }

  if (minutes == 1) { string = string + minutes + ' ' + t('minute') + ' ' } else if (minutes > 1 || minutes == 0) { string = string + minutes + ' ' + t('minutes') + ' ' }

  if (diff < 0) { string = string + t('ago') }

  return string
}

function initialize() {
  // Translation files load after this script, so an unknown stored language
  // can only be detected here, not where selectedLANGUAGE is first read.
  if (translations[selectedLANGUAGE] === undefined) {
    selectedLANGUAGE = translations[alertOptions.defaultLanguage] !== undefined ? alertOptions.defaultLanguage : Object.keys(translations)[0]
  }
  buildLegend()
  map = L.map('map-canvas', {
    zoom: alertOptions.zoom,
    fullscreenControl: true,
    scrollWheelZoom: true,
    center: alertOptions.center
  })

  // use map panes to set layer z-index values
  map.createPane('Extreme');
  map.getPane('Extreme').style.zIndex = 585;
  map.createPane('Severe');
  map.getPane('Severe').style.zIndex = 584;
  map.createPane('Moderate');
  map.getPane('Moderate').style.zIndex = 583;
  map.createPane('Minor');
  map.getPane('Minor').style.zIndex = 582;
  map.createPane('Default');
  map.getPane('Default').style.zIndex = 581;

  // user location disabled
  if (alertOptions.useLocation == true) { centerUserLocation() }

  // mapbox access token
  // https://www.mapbox.com/account/

  if (alertOptions.displayWMS) {
    var wmsLayer = L.tileLayer.wms(alertOptions.displayOptions.endpoint, alertOptions.displayOptions.params).addTo(map);
  }

  map.createPane('labels');
  // This pane is above markers but below popups
  map.getPane('labels').style.zIndex = 590;
  // Layers in this pane are non-interactive and do not obscure mouse/touch events
  map.getPane('labels').style.pointerEvents = 'none';
  nameLayer = L.tileLayer(alertOptions.mapTileSource, {
    attribution: '&copy; <a href="http://osm.org/copyright">OpenStreetMap</a> contributors, <a href="' + alertOptions.attributionLink + '">' + alertOptions.attribution + '</a>',
    pane: 'labels',
    opacity: 0.35
  }).addTo(map)

  nameLayer = L.tileLayer(alertOptions.mapTileSource, {
    attribution: '&copy; <a href="http://osm.org/copyright">OpenStreetMap</a> contributors, <a href="' + alertOptions.attributionLink + '">' + alertOptions.attribution + '</a>',
    opacity: 1
  }).addTo(map)

  //make a new marker and add it to its layer
  const addMarker = (lat, lng, name, color, markerLayer) => {
    if (lat != null && lng != null) {
      var marker = L.circleMarker([lat, lng], {
        radius: 2,
        color: color,
        weight: 6,
        opacity: 1,
      })
      marker.bindTooltip(name, {
        permanent: true,
        direction: 'center',
        offset: [0, 12],
        className: 'pointlabel'
      });
      markerLayer.addLayer(marker);
    }
  }

  var layerList = []
  // make a new layer with configured zoom levels and color
  const makeLayer = ({ maxZoom, minZoom, fillColor, locations }) => {
    const layer = {
      minZoom: minZoom,
      maxZoom: maxZoom,
      fillColor: fillColor,
      markerLayer: new L.FeatureGroup()
    }
    locations.map((item) => addMarker(item.lat, item.lon, item.name, fillColor, layer.markerLayer))
    layerList.push(layer)
  }

  if (alertOptions.customLocations) {
    // refresh wanted/unwanted layers on zoom
    map.on('zoomend', function () {
      layerList.map((layer) => {
        map.getZoom() < layer.minZoom || map.getZoom() > layer.maxZoom ?
          map.removeLayer(layer.markerLayer) : map.addLayer(layer.markerLayer)
      })
    })
    locations.map((item) => makeLayer(item))
  }

  var southWest = new L.LatLng(alertOptions.bounds.south, alertOptions.bounds.east)
  var northEast = new L.LatLng(alertOptions.bounds.north, alertOptions.bounds.west)
  var bounds = new L.LatLngBounds(southWest, northEast)
  map.fitBounds(bounds, { padding: [5, 5] })

  document.getElementById('eventType').addEventListener('change', function () {
    debug('Event Type selected: ' + document.getElementById('eventType').value)
    if (document.getElementById('eventType').value != '') { selectedEVENT = document.getElementById('eventType').value } else { selectedEVENT = null }
    showMarkers(selectedDAY)
    showPolygons(selectedDAY)

  })

  $('#lang').html('')
  $(Object.keys(translations)).each(function (i, lang) {
    debug('Added language ' + lang + ' to language dropdown menu.')
    $('#lang').append($('<option>').attr('value', lang).text(translations[lang][lang]))
    if (lang === selectedLANGUAGE) { $('#lang').val(lang).change() }
  })

  $('#lang').on('change', function () {
    // Call the changeLanguage function
    changeLanguage();

    var Table = document.getElementById("legend-icon-names")
    Table.innerHTML = ""
    activeMarkerList = []
    showMarkers(selectedDAY)
    showPolygons(selectedDAY)

  });

  if (Object.keys(translations).length < 2) { $('#lang').css('display', 'none') }

  updateEventSelect()
  setInterval(updateData, alertOptions.refresh * 1000)
  changeLanguage()

  initTopRightToolbar()

}

function updateEventSelect() {
  $('#eventType').html('')
  $('#eventType').append($('<option>').attr('value', '').text(t('All Hazard Types')))
  $(Object.keys(alertOptions.eventTypes)).each(function (i, eventType) {
    debug('Added eventType ' + eventType + ' to eventType dropdown menu.')
    $('#eventType').append($('<option>').attr('value', eventType).text(t(alertOptions.eventTypes[eventType])))
    if (eventType === selectedEVENT) { $('#eventType').val(eventType).change() }
  })
}

function changeLanguage() {

  debug('Language selected: ' + document.getElementById('lang').value)
  selectedLANGUAGE = document.getElementById('lang').value
  localStorage.setItem('userLanguage', selectedLANGUAGE)

  // Translate Legend
  $('#levelNoneText').text(t('no awareness needed'))
  $('#levelGreenText').text(t('minor threat'))
  $('#levelYellowText').text(t('potentially dangerous'))
  $('#levelOrangeText').text(t('dangerous'))
  $('#levelRedText').text(t('very dangerous'))

  document.querySelector('.leaflet-control-zoom-in').title = t('Zoom in');
  document.querySelector('.leaflet-control-zoom-out').title = t('Zoom out');

  // Translate top-right toolbar button tooltips on language change
  var filterToggleBtn = document.getElementById('filter-toggle-btn')
  if (filterToggleBtn) filterToggleBtn.title = t('Filters')
  var iconLegendToggleBtn = document.getElementById('icon-legend-btn')
  if (iconLegendToggleBtn) iconLegendToggleBtn.title = t('Map legend')

  var dayControlDiv = document.createElement('div')
  DayControl(dayControlDiv, map)

  dayControlDiv.index = 1
  // dayControlDiv.style['padding-top'] = '10px';
  dayControlDiv.style['border'] = 'none'

  if (dayControll !== undefined) { map.removeControl(dayControll) }

  addControlPlaceholders(map)
  dayControll = new L.Control.Zoom({ position: 'horizontalcentertop' }).addTo(map)
  dayControll._container.style['border'] = 'none'
  $(dayControll._container).html(dayControlDiv)

  updateEventSelect()
  updateData()
}

function buildLegend() {
  // Rebuild legend if useMinorThreat is true
  if (alertOptions.useMinorThreat) {
    var div = document.getElementById('legend-warning-types');
    div.innerHTML = '';

    var levels = [
      { id: 'levelGreen', textId: 'levelGreenText', text: 'minor threat' },
      { id: 'levelYellow', textId: 'levelYellowText', text: 'potentially dangerous' },
      { id: 'levelOrange', textId: 'levelOrangeText', text: 'dangerous' },
      { id: 'levelRed', textId: 'levelRedText', text: 'very dangerous' }
    ];

    for (var i = 0; i < levels.length; i++) {
      var row = document.createElement('div');
      row.className = 'warning-row';

      var colorSpan = document.createElement('span');
      colorSpan.className = 'colorLegend';
      colorSpan.id = levels[i].id;

      var textSpan = document.createElement('span');
      textSpan.id = levels[i].textId;
      textSpan.textContent = levels[i].text;

      row.appendChild(colorSpan);
      row.appendChild(textSpan);
      div.appendChild(row);
    }
  }
}


let activeMarkerList = []

const addToMapLegend = (object, day) => {
  var table = document.getElementById('legend-icon-names')
  var row = table.insertRow(table.rows.length)
  var cell1 = row.insertCell(0)
  var cell2 = row.insertCell(1)
  cell1.innerHTML = `<img src=\"${object.iconUrl}" width=\"30px\" height=\"30px\" style=\"border-radius:3px\">`
  cell2.innerHTML = object.name
}

// Create additional Control placeholders
function addControlPlaceholders(mapObject) {
  var corners = mapObject._controlCorners

  var l = 'leaflet-'

  var container = mapObject._controlContainer

  function createCorner(vSide, hSide) {
    var className = l + vSide + ' ' + l + hSide

    corners[vSide + hSide] = L.DomUtil.create('div', className, container)
  }

  createCorner('horizontalcenter', 'top')
  createCorner('horizontalcenter', 'bottom')
  createCorner('verticalcenter', 'left')
  createCorner('verticalcenter', 'right')
}

function updateData() {
  debug('Updating data:');

  if (alertOptions.subDirectories) {
    // Handle subdirectories
    $.getJSON('list.php', { dir: alertOptions.subDirectories }, function (data) {
      if (data) {
        processCAP(data); // Process the fetched data
      }

      if (alertOptions.showUpdateTime === true) {
        // Fetch the last updated time for the subdirectories
        $.getJSON('lastUpdated.php', { dir: alertOptions.subDirectories }, function (lastUpdatedData) {
          if (lastUpdatedData) {
            const formattedLocalTimeWithOffset = convertUtcToLocal(lastUpdatedData);
            $('#sentDate').html(`${t('Updated')}: ${formattedLocalTimeWithOffset}`);
          } else {
            $('#sentDate').html(`${t('Updated')}: ${t('Unknown')}`);
          }
        });
      }
    });
  } else {
    // Default case without subdirectories
    $.getJSON('list.php', processCAP);

    $.getJSON('lastUpdated.php', function (data) {
      if (alertOptions.showUpdateTime === true) {
        if (data) {
          const formattedLocalTimeWithOffset = convertUtcToLocal(data);
          $('#sentDate').html(`${t('Updated')}: ${formattedLocalTimeWithOffset}`);
        } else {
          $('#sentDate').html(`${t('Updated')}: ${t('Unknown')}`);
        }
      }
    });
  }
}

function centerUserLocation() {
  // Try HTML5 geolocation.
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(function (position) {
      var pos = {
        lat: position.coords.latitude,
        lng: position.coords.longitude
      }

      var icon = L.icon({
        iconUrl: 'img/location.svg'
      })

      var marker = L.marker(pos, { icon: icon }).addTo(map)
      map.setView([position.coords.latitude, position.coords.longitude])
    }, function () {
      debug('Unable to get location')
    })
  } else {
    // Browser doesn't support Geolocation
    debug("Browser doesn't support Geolocation")
  }
}

// Pick the eventTypes entry an alert belongs to. A phrase at the START of the
// event text wins (longest one, so "flash flood" beats "flood" for "Flash flood
// warning"), which is what lets flood and flash flood/urban flood be separate
// rows. Only when nothing matches at the start does this fall back to a phrase
// anywhere in the text, which is what keys like "wind" ("Strong wind warning")
// rely on. There, too, the longest phrase wins, so "Heavy rain and thunderstorm
// warning" goes to "thunderstorm" and not to "rain"; config order only breaks
// ties.
function eventCategory(eventRaw) {
  var startMatch = null, startLength = 0, anywhereMatch = null, anywhereLength = 0;
  for (var key in alertOptions.eventTypes) {
    var phrases = key.split(',');
    for (var i = 0; i < phrases.length; i++) {
      var phrase = phrases[i].trim().toLowerCase();
      if (!phrase) { continue }
      if (eventRaw.indexOf(phrase) === 0) {
        if (phrase.length > startLength) { startMatch = key; startLength = phrase.length }
      } else if (phrase.length > anywhereLength && eventRaw.includes(phrase)) {
        anywhereMatch = key; anywhereLength = phrase.length
      }
    }
  }
  return startMatch || anywhereMatch
}

function findMatchingName(name) {
  var key = eventCategory(name);
  return key ? t(alertOptions.eventTypes[key]) : "No key/value pair found";
}

function getSenderName(alert, info) {
  var configured = alertOptions.senderName
  if (configured && typeof configured === 'object') {
    configured = configured[selectedLANGUAGE] !== undefined ? configured[selectedLANGUAGE] : configured['default']
  }
  if (configured) { return configured }
  if (info.querySelector('senderName')) { return info.querySelector('senderName').textContent }
  return alert.querySelector('sender').textContent
}

function showMarkers(day) {
  // Clear previous marker locations tracking
  markerLocations = [];

  for (var i = 0; i < markers.length; i++) {

    if (alertOptions.showIconLegend) {
      const activeMarker = {
        iconUrl: markers[i].options.icon.options.iconUrl,
        name: findMatchingName(markers[i].options.capEvent),
        fromDate: markers[i].options.fromDate,
        toDate: markers[i].options.toDate
      };

      const fromDate = new Date(activeMarker.fromDate);
      const toDate = new Date(activeMarker.toDate);

      const isNewMarker = activeMarkerList.every(marker =>
        marker.name !== activeMarker.name && marker.iconUrl !== activeMarker.iconUrl);

      const isDateInRange = (day === null) || (fromDate.isBeforeDay(day) && toDate.isAfterDay(day));

      if (isNewMarker && isDateInRange) {
        activeMarkerList.push(activeMarker);
        addToMapLegend(activeMarker, day);
      }
    }

    var fromDate = new Date(markers[i].options.fromDate);
    var toDate = new Date(markers[i].options.toDate);

    var combinedEvents = [selectedEVENT];

    // No selection is null from the dropdown but '' before the user has touched
    // it, and both mean "show everything".
    function shouldDisplayMarker(polygon, event) {
      return !event || eventCategory(polygon.options.capEvent) === event;
    }

    for (let n = 0; n < combinedEvents.length; n++) {
      const polygon = polygons[i];
      const marker = markers[i].getElement();

      // Hide marker if area is less than the limit
      if (polygon.options.polygonArea < alertOptions.areaLimitForMarkers) {
        marker.style.display = 'none';
        continue;
      }

      // Calculate the centroid of the polygon to use as the marker position
      const centroid = polygon.getBounds().getCenter();
      const markerLocationKey = `${centroid.lat},${centroid.lng}`;
      const locationCount = markerLocations.filter(loc => loc === markerLocationKey).length;

      if (!day && day !== 0) {
        if (shouldDisplayMarker(polygon, combinedEvents[n])) {
          marker.style.display = 'inline'; // Show marker

          if (locationCount > 0) {
            // Apply displacement based on how many markers are already in this location
            xDisplacement = (alertOptions.iconWidth + 5) * locationCount;
            marker.style.marginLeft = `${xDisplacement}px`;
          } else {
            marker.style.marginLeft = '0px'; // No displacement for the first marker
          }

          // Track the marker location
          markerLocations.push(markerLocationKey);
        } else {
          marker.style.display = 'none'; // Hide marker
        }
        continue;
      }

      // Handle cases where the day is within range
      if (fromDate.isBeforeDay(day) && toDate.isAfterDay(day)) {
        if (shouldDisplayMarker(polygon, combinedEvents[n])) {
          marker.style.display = 'inline'; // Show marker

          if (locationCount > 0) {
            // Apply displacement for markers that are in the same location
            xDisplacement = (alertOptions.iconWidth + 5) * locationCount;
            marker.style.marginLeft = `${xDisplacement}px`;
          } else {
            marker.style.marginLeft = '0px'; // No displacement for the first marker
          }

          // Track the marker location
          markerLocations.push(markerLocationKey);
        } else {
          marker.style.display = 'none'; // Hide marker
        }
      } else {
        marker.style.display = 'none'; // Hide marker if day is not in range
      }
    }
  }

  debug('Number of markers ' + markers.length);

  // Update the color of the day control squares if extendedDayControl is enabled
  if (alertOptions.extendedDayControl) {
    square0.style.backgroundColor = checkButtonColor(0, polygons);
    square1.style.backgroundColor = checkButtonColor(1, polygons);
    square2.style.backgroundColor = checkButtonColor(2, polygons);
    square3.style.backgroundColor = checkButtonColor(3, polygons);
    square4.style.backgroundColor = checkButtonColor(4, polygons);
    square5.style.backgroundColor = checkButtonColor(5, polygons);
  }
}


function showPolygons(day) {
  for (var i = 0; i < polygons.length; i++) {
    var fromDate = new Date(polygons[i].options.fromDate)
    var toDate = new Date(polygons[i].options.toDate)

    var matchesEvent = !selectedEVENT || eventCategory(polygons[i].options.capEvent) === selectedEVENT
    var inRange = day == null || (fromDate.isBeforeDay(day) && toDate.isAfterDay(day))

    polygons[i].getElement().style.display = (matchesEvent && inRange) ? 'inline' : 'none'
  }
  debug('Number of polygons: ' + polygons.length)
}
var data
function processCAP(json) {
  debug('Loaded JSON: ' + json)

  // Clear all markers
  // clear all previous polygons and markers before adding new ones
  mapMarkers.clearLayers()
  xDisplacement = 0;
  markerLocations = [];
  markers = []

  // Clear all polygons
  // clear all previous polygons and markers before adding new ones
  mapPolygons.clearLayers()

  polygons = []

  if (json !== null) {
    for (var i = 0; i < json.length; i++) {
      debug('Loading CAP file: ' + json[i])
      $.get(json[i], function (data) {
        doCAP(data)
      })
    }
  }
}

let highestWarningLevel = 'white'

const checkButtonColor = (dayIndex, layersArray) => {

  const warnings = {
    red: false,
    orange: false,
    yellow: false
  }

  for (const layer of layersArray) {
    if (layer.options.fromDate && layer.options.toDate) {
      const fromDate = new Date(layer.options.fromDate)
      const toDate = new Date(layer.options.toDate)

      if (fromDate.isBeforeDay(dayIndex) && toDate.isAfterDay(dayIndex)) {
        if (layer.options.fillColor === '#FF0000') {
          highestWarningLevel = 'red'
          warnings.red = true
        } else if (layer.options.fillColor === '#FFA500') {
          if (highestWarningLevel !== 'red') {
            highestWarningLevel = 'orange'
          }
          warnings.orange = true
        } else if (layer.options.fillColor === '#FFFF00') {
          if (highestWarningLevel !== 'red' && highestWarningLevel !== 'orange') {
            highestWarningLevel = 'yellow'
          }
          warnings.yellow = true
        }
      }
    }
  }
  if (dayIndex === 5) {
    return highestWarningLevel
  }

  if (warnings.red) {
    return 'red'
  } else if (warnings.orange) {
    return 'orange'
  } else if (warnings.yellow) {
    return 'yellow'
  } else {
    return 'white'
  }
}

let prevButton = null;

const setActiveButton = (selectedButton) => {

  selectedButton.classList.add('active')
  if (prevButton !== null && prevButton != selectedButton) {
    prevButton.classList.remove('active')
  }
  prevButton = selectedButton
}

const setEventListener = (selected, number, debugMsg) => {
  selected.addEventListener('click', function () {
    selectedDAY = number
    var Table = document.getElementById("legend-icon-names")
    Table.innerHTML = ""
    activeMarkerList = []
    showMarkers(number)
    showPolygons(number)
    setActiveButton(selected)
    debug(debugMsg)
  })
}

const generateDayText = (day) => {
  const todayIndex = new Date().getDay()
  const dayOffset = day - todayIndex

  if (!alertOptions.showDayNames) {
    if (dayOffset === 0) return t("Today")
    if (dayOffset === 1) return t("Tomorrow")
    if (dayOffset === 2) return t("Day after tomorrow")
    return t(`Day ${dayOffset + 1}`)
  }

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return t(days[day % 7])
}

function generateDate(offset) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  const result = dayjs(date).format(alertOptions.dayDateFormat)
  return result;
}

function DayControl(controlDiv) {
  // Make the colored squares for day buttons if needed.
  if (alertOptions.extendedDayControl) {
    for (let i = 0; i < 6; i++) {
      window['square' + i] = document.createElement('div')
      window['square' + i].className = 'color-square'
      squares.push(window['square' + i])
    }
  }
  if (alertOptions.dayControl == false) { return }

  var today = new Date()
  var day = today.getDay()
  // Set the center property upon construction
  //    control.center_ = center;
  controlDiv.classList.add('controlDiv');

  const isExtended = alertOptions.extendedDayControl
  
  if (alertOptions.day0Control) {
    const setDay0UI = document.createElement('div')
    setDay0UI.id = 'setDay0UI'
    setDay0UI.title = t('Click to show alerts for today')
    const dayTextElement = document.createElement('div')
    const dayText = isExtended ? generateDayText(day) + '<br>' + generateDate(0) : t('Today')

    dayTextElement.innerHTML = dayText
    setDay0UI.appendChild(dayTextElement)
    if (isExtended) {
      setDay0UI.appendChild(square0)
    }
    controlDiv.appendChild(setDay0UI)
    selectedDAY === 0 && setActiveButton(setDay0UI)
    setEventListener(setDay0UI, 0)
  }

  if (alertOptions.day1Control) {
    const setDay1UI = document.createElement('div')
    setDay1UI.id = 'setDay1UI'
    setDay1UI.title = t('Click to show alerts for tomorrow')
    const dayTextElement = document.createElement('div')
    const dayText = isExtended ? generateDayText(day + 1) + '<br>' + generateDate(1) : t('Tomorrow')

    dayTextElement.innerHTML = dayText
    setDay1UI.appendChild(dayTextElement)
    if (isExtended) {
      setDay1UI.appendChild(square1)
    }
    controlDiv.appendChild(setDay1UI)
    setEventListener(setDay1UI, 1, 'Show events for tomorrow.')
  }

  if (alertOptions.day2Control) {
    const setDay2UI = document.createElement('div')
    setDay2UI.id = 'setDay2UI'
    setDay2UI.title = t('Click to show alerts for day after tomorrow')
    const dayTextElement = document.createElement('div')
    const dayText = isExtended ? generateDayText(day + 2) + '<br>' + generateDate(2) : t('Day after tomorrow')

    dayTextElement.innerHTML = dayText
    setDay2UI.appendChild(dayTextElement)
    if (isExtended) {
      setDay2UI.appendChild(square2)
    }
    controlDiv.appendChild(setDay2UI)
    setEventListener(setDay2UI, 2, 'Show events for day after tomorrow.')
  }

  if (alertOptions.day3Control) {
    const setDay3UI = document.createElement('div')
    setDay3UI.id = 'setDay3UI'
    setDay3UI.title = t('Click to show alerts for day 4')

    const dayTextElement = document.createElement('div')
    const dayText = isExtended ? generateDayText(day + 3) + '<br>' + generateDate(3) : t('Day 4')

    dayTextElement.innerHTML = dayText
    setDay3UI.appendChild(dayTextElement)
    if (isExtended) {
      setDay3UI.appendChild(square3)
    }
    controlDiv.appendChild(setDay3UI)
    setEventListener(setDay3UI, 3, 'Show events for day 4.')
  }

  if (alertOptions.day4Control) {
    const setDay4UI = document.createElement('div')
    setDay4UI.id = 'setDay4UI'
    setDay4UI.title = t('Click to show alerts for day 5')

    const dayTextElement = document.createElement('div')
    const dayText = isExtended ? generateDayText(day + 4) + '<br>' + generateDate(4) : t('Day 5')

    dayTextElement.innerHTML = dayText
    setDay4UI.appendChild(dayTextElement)
    if (isExtended) {
      setDay4UI.appendChild(square4)
    }
    controlDiv.appendChild(setDay4UI)
    setEventListener(setDay4UI, 4, 'Show events for day 5.')
  }

  if (alertOptions.allDayControl) {
    const setAllDaysUI = document.createElement('div')
    setAllDaysUI.id = 'setAllDaysUI'
    setAllDaysUI.title = t('Click to show all active alerts')

    const dayTextElement = document.createElement('div')
    const dayText = isExtended ? `${t('All')} <br> ${t('days')}` : t('All')

    dayTextElement.innerHTML = dayText
    setAllDaysUI.appendChild(dayTextElement)
    if (isExtended) {
      setAllDaysUI.appendChild(square5)
    }
    controlDiv.appendChild(setAllDaysUI)
    selectedDAY === null && setActiveButton(setAllDaysUI)
    setEventListener(setAllDaysUI, null, 'Show all events.')
  }
}

function doCAP(dom) {
  xDisplacement = 0
  xDisplacementValue = 0
  debug('Loaded CAP:\n' +
    '- Identifier: ' + dom.querySelector('identifier').textContent + '\n' +
    // "- Web:     " + (dom.querySelector('web').textContent || "") + "\n"+
    '- Sent by: ' + dom.querySelector('sender').textContent + '\n' +
    '- Sent at: ' + dom.querySelector('sent').textContent)

  var alert = dom.querySelector('alert')
  var info = alert.querySelector('info')
  var infos = alert.querySelectorAll('info')
  var severity = info.querySelector('severity').textContent
  var areapolygons = info.querySelectorAll('polygon')
  var parameters = info.querySelectorAll('parameter')
  var d = new Date(alert.querySelector('sent').textContent)
  var windSpeed, windDirection, waveHeight, waveDirection, swellHeight, surfHeight
  var eventSelector = info.querySelector('event').textContent
    .replace('High risk of', '')
    .replace('Very high risk of', '')
    .replace('Extreme risk of', '')
    .replace('Low', '')
    .replace('High', '')
    .replace('High Seas', '')
    .replace('Severe storm force', '')
    .replace('Hurricane force', '')
    .replace('Dense', '')
    .replace('Very', '')
    .replace('Very dense', '')
    .replace('Very heavy', '')
    .replace('Extremely heavy', '')
    .replace('Very intensive', '')
    .replace('Extremely intensive', '')
    .replace('Severe weather for', '')
    .replace('Moderate to Fresh', '')
    .replace('Very high', '')
    .replace('Gale force', '')
    .replace('Strong', '')
    .replace('Moderate', '')
    .replace('Heavy', '')
    .replace('Extreme', '')
    .replace('Severe', '')
    .replace('Intensive', '')
    .replace('High risk of', '')
    .replace('Poor', '')
    .trim().split(' ')[0].trim().toLowerCase()
  var eventRaw = info.querySelector('event').textContent.toLowerCase()


  // Check available languages
  languages = []
  for (var ie = 0; ie < infos.length; ie++) {
    if (infos[ie].querySelector('language').textContent == selectedLANGUAGE) { info = infos[ie] }
    languages.push(infos[ie].querySelector('language').textContent)
  }
  debug('Languages: ' + languages)

  // Collect area names from the selected-language <info> block, de-duplicated.
  // Reading here (after the language is chosen above) makes the area names
  // follow the selected language. Splitting on commas + de-duping avoids
  // repeated names like "Shida Kartli, Shida Kartli, ...".
  var areaDescs = info.querySelectorAll('areaDesc')
  var areaParts = []
  for (var ad = 0; ad < areaDescs.length; ad++) {
    areaDescs[ad].textContent.split(',').forEach(function (part) {
      var name = part.trim()
      if (name && areaParts.indexOf(name) === -1) areaParts.push(name)
    })
  }
  var area = areaParts.join(', ')

  // Use CAP field onset if available (f.eg. SmartAlert)
  // Otherwise use CAP field effective (f.eg. NOAA)
  if (info.querySelector('onset')) {
    var fromDate = new Date(info.querySelector('onset').textContent)
    var fromDateISO = info.querySelector('onset').textContent
  } else if (info.querySelector('effective')) {
    var fromDate = new Date(info.querySelector('effective').textContent)
    var fromDateISO = info.querySelector('effective').textContent
  }

  var toDate = new Date(info.querySelector('expires').textContent)
  var dnow = new Date()

  if (!toDate.isAfterDay(0)) { return }

  events.push(eventSelector)

  debug('Event: ' + events)
  debug('Area Description: ' + area)
  debug('Number of polygons: ' + areapolygons.length)

  for (var v = 0; v < parameters.length; v++) {
    if (parameters[v].querySelector('valueName').textContent == 'WindSpeed') { windSpeed = Math.round(parameters[v].querySelector('value').textContent) }
    if (parameters[v].querySelector('valueName').textContent == 'WindDirection') { windDirection = Math.round(parameters[v].querySelector('value').textContent) }
    if (parameters[v].querySelector('valueName').textContent == 'WaveHeight') { waveHeight = Math.round(parameters[v].querySelector('value').textContent) }
    if (parameters[v].querySelector('valueName').textContent == 'SwellHeight') { swellHeight = Math.round(parameters[v].querySelector('value').textContent) }
    if (parameters[v].querySelector('valueName').textContent == 'SurfHeight') { surfHeight = Math.round(parameters[v].querySelector('value').textContent) }
    debug(parameters[v].querySelector('valueName').textContent)
    debug(parameters[v].querySelector('value').textContent)
  }

  for (p = 0; p < areapolygons.length; p++) {
    var color
    var zindex
    var latLngs = areapolygons[p].textContent.split(' ')

    // create polygon
    var i; var latLng; var path = []

    for (i = 0; i < latLngs.length - 1; i++) {
      var latLng = latLngs[i].split(',')
      path.push(new L.LatLng(parseFloat(latLng[0]), parseFloat(latLng[1])))
    }

    var fillOpacity = alertOptions.polygonOptions.fillOpacity || 0.85

    switch (severity) {
      case 'Extreme':
        color = '#FF0000'
        strokeColor = '#cc0000'
        zindex = 4
        break
      case 'Severe':
        color = '#FFA500'
        strokeColor = '#ba7901'
        zindex = 3
        break
      case 'Moderate':
        color = '#FFFF00'
        strokeColor = '#afaf01'
        zindex = 2
        break
      case 'Minor':
        color = '#00FF00'
        strokeColor = '#01a801'
        zindex = 1
        break
      default:
        color = '#FFFFFF'
        strokeColor = '#bcbcbc'
    }

    var strokeWeight = alertOptions.polygonOptions.strokeWeight || 1
    var areapolygon = L.polygon(path, {
      pane: severity,
      paths: path,
      fillColor: color,
      fillOpacity: fillOpacity,
      color: '#303193',
      opacity: alertOptions.polygonOptions.strokeOpacity || 1,
      weight: strokeWeight,
      map: map,
      visible: false,
      fromDate: fromDateISO,
      toDate: info.querySelector('expires').textContent,
      capEvent: eventRaw,
      polygonArea: polygonArea(path),
      zIndex: zindex
    })

    // force style after creation
    areapolygon.setStyle({
      fillOpacity: fillOpacity,
      weight: strokeWeight
    })

    // add polygons to a polygongroup
    areapolygon.addTo(mapPolygons)
    mapPolygons.addTo(map)

    polygons.push(areapolygon)
    var bounds = areapolygon.getBounds()

    var markerLocation = bounds.getCenter()
    var test = parseFloat(markerLocation['lat']).toFixed(4) + ' ' + parseFloat(markerLocation['lng']).toFixed(4)

    var value = coordinatesExist(markerLocations, test)
    if (alertOptions.polygonOptions.preventSymbolOverlapping === true) {
      xDisplacement = (alertOptions.iconWidth + 5) * value
    } else {
      xDisplacement = 0
    }
    markerLocations.push(test)

    var symbolPath = 'img/'
    if (alertOptions.transparentIcons === true && alertOptions.customIcons === false)
      var symbolPath = 'img/transparent/'
    if (alertOptions.customIcons === true)
      var symbolPath = 'img/custom/'
    if (alertOptions.transparentIcons === true && alertOptions.customIcons === true)
      var symbolPath = 'img/custom/transparent/'

    function createIcon(symbolPath, alertOptions, eventRaw, windSpeed, windDirection, waveHeight, swellHeight, surfHeight, eventSelector) {
      // Set default icon
      let iconUrl = symbolPath + 'gale.png';  // Fallback icon
      let iconSize = [alertOptions.iconWidth, alertOptions.iconHeight];
      let iconAnchor = [alertOptions.iconWidth / 2 + alertOptions.xDisplacement || 0, alertOptions.iconWidth / 2];
      let popupAnchor = [0, 0];

      // The numeric icons are what the CAP parameters exist for, so they win when
      // numberIcons is on. Without them the event name decides, and the static
      // parameter symbols are only a fallback for events the list does not know:
      // otherwise one WindSpeed parameter would give the same phenomenon two
      // different symbols depending on whether the parameter happens to be there.
      let parameterIcon = null;
      if (windSpeed > 0) {
        parameterIcon = alertOptions.numberIcons
          ? `wind.php?speed=${windSpeed}&direction=${windDirection}`
          : 'wind-speed.png';
      } else if (waveHeight > 0) {
        parameterIcon = alertOptions.numberIcons ? `wave.php?height=${waveHeight}` : 'wave-height.png';
      } else if (swellHeight > 0) {
        parameterIcon = alertOptions.numberIcons ? `wave.php?height=${swellHeight}` : 'swell-height.png';
      } else if (surfHeight > 0) {
        parameterIcon = alertOptions.numberIcons ? `wave.php?height=${surfHeight}` : 'surf-height.png';
      }

      if (alertOptions.numberIcons && parameterIcon) {
        iconUrl = symbolPath + parameterIcon;
      } else {
        // Handle events based on eventRaw or eventSelector
        let eventMapping = [
          { match: 'earthquake', icon: 'earthquake.png' },
          { match: 'fire', icon: 'fire.png' },
          { match: 'drought', icon: 'drought.png' },
          { match: 'craft', icon: 'smallcraft.png' },
          { match: 'heat wave', icon: 'high-temperature.png' },
          { match: 'large wave', icon: 'wave.png' },
          { match: 'wave', icon: 'wave-height.png' },
          { match: 'dust', icon: 'dust.png' },
          { match: 'gale', icon: 'gale.png' },
          { match: 'fog', icon: 'fog.png' },
          { match: 'frost', icon: 'frost.png' },
          { match: 'heat', icon: 'high-temperature.png' },
          { match: 'cold', icon: 'cold.png' },
          { match: 'avalanche', icon: 'avalanche.png' },
          { match: 'slippery', icon: 'slippery.png' },
          { match: 'snow', icon: 'snow.png' },
          { match: 'rain', icon: 'rainfall.png' },
          { match: 'shower', icon: 'rainfall.png' },
          { match: 'icing', icon: 'snow.png' },
          { match: 'sleet', icon: 'sleet.png' },
          { match: 'wet snow', icon: 'snow.png' },
          { match: 'wind', icon: 'wind.png' },
          { match: 'tsunami', icon: 'tsunami.png' },
          { match: 'tornado', icon: 'tornado.png' },
          { match: 'waterspout', icon: 'waterspout.png' },
          { match: 'volcanic', icon: 'volcano.png' },
          { match: 'thunderstorm', icon: 'thunderstorm.png' },
          { match: 'lightning', icon: 'thunderstorm.png' },
          { match: 'hail', icon: 'hail.png' },
          { match: 'hurricane', icon: 'tropical-hurricane.png' },
          { match: 'super', icon: 'supertyphoon.png' },
          { match: 'typhoon', icon: 'typhoon.png' },
          { match: 'tropical storm', icon: 'tropical-storm.png' },
          { match: 'sea storm', icon: 'wave.png' },
          { match: 'severe tropical storm', icon: 'severe-tropical-storm.png' },
          { match: 'visibility', icon: 'fog.png' },
          { match: 'depression', icon: 'tropical-depression.png' },
          { match: 'tropical', icon: 'cyclone.png' },
          { match: 'landslide', icon: 'landslide.png' },
          { match: 'soil moisture', icon: 'soil-moisture.png' },
          { match: 'high daytime temperature', icon: 'high-day-temp.png' },
          { match: 'high nighttime temperature', icon: 'high-night-temp.png' },
          { match: 'high temperature', icon: 'high-temperature.png' },
          { match: 'low temperature', icon: 'low-temperature.png' },
          { match: 'temperature', icon: 'temperature.png' },
          { match: 'temp', icon: 'temperature.png' },
          { match: 'storm surge', icon: 'flood.png' },
          { match: 'high river level', icon: 'high-river-level.png' },
          { match: 'low river level', icon: 'low-river-level.png' },
          { match: 'local flood', icon: 'low-river-level.png' },
          { match: 'river flood', icon: 'river-flood.png' },
          { match: 'flash flood reservoir', icon: 'flash-flood-reservoir.png' },
          { match: 'flash flood probability', icon: 'flash-flood-probability.png' },
          { match: 'flash flood', icon: 'flash-flood.png' },
          { match: 'urban flood', icon: 'flash-flood.png' },
          { match: 'flood', icon: 'flood.png' },
          { match: 'disturbance', icon: 'disturbance.png' },
          { match: 'high tide', icon: 'high-tide.png' },
          { match: 'mudflow', icon: 'mudflow.png' },
          { match: 'uv radiation', icon: 'uv.png' },
          { match: 'precipitation', icon: 'rainfall.png'},
          { match: 'mixed precipitation', icon: 'mixed.png'},
          { match: 'air quality', icon: 'air-quality.png'},
          { match: 'glacier lake outburst', icon: 'glacier-lake-outburst.png'},
        ];

        // A country that names a symbol for each dropdown row in eventIcons gets
        // exactly those, whatever words the event text happens to contain.
        let matched = alertOptions.eventIcons ? alertOptions.eventIcons[eventCategory(eventRaw)] : null;
        for (let event of eventMapping) {
          if (matched) break;
          if (eventRaw.includes(event.match)) {
            matched = event.icon;
          }
        }
        iconUrl = symbolPath + (matched || parameterIcon || 'gale.png');
      }

      // Create the icon using Leaflet's L.icon
      return L.icon({
        iconUrl: iconUrl,
        iconSize: iconSize,
        iconAnchor: iconAnchor,
        popupAnchor: popupAnchor
      });
    }

    const icon = createIcon(symbolPath, alertOptions, eventRaw, windSpeed, windDirection, waveHeight, swellHeight, surfHeight, eventSelector);

    var marker
    if (icon != null) {
      // create a marker for polygon
      marker = L.marker(markerLocation,
        {
          icon: icon,
          visible: false,
          icon: icon,
          fromDate: fromDateISO,
          toDate: info.querySelector('expires').textContent,
          capEvent: eventRaw,
        })
      marker.addTo(mapMarkers)
      mapMarkers.addTo(map)
    } else {
      marker = L.marker(markerLocation, { icon: null })
      marker.addTo(mapMarkers)
      mapMarkers.addTo(map)
    }

    // create an infowindow
    var senderName = getSenderName(alert, info)
    var senderWeb = alert.querySelector('web') ? dom.querySelector('web').textContent : null

    // The panel shows the plain name, the popup sentence adds a case ending to
    // it, so both need to be wrapped in the same link.
    var linkSender = function (text) {
      return senderWeb ? '<a href="http://' + senderWeb + '">' + text + '</a>' : text
    }

    var sender = linkSender(senderName)

    alertOptions.hideSender ? $('#senderName').html('') : $('#senderName').html(sender)


    if (dnow.getTime() > fromDate.getTime() && alertOptions.displayActiveFor) {
      var active_str = '<i>' + t('Active for next') + ' <b>' + toDate.dateDiff() + '</b></i>'
    } else {
      var active_str = ''
    }

    var sentDate = alert.querySelector('sent').textContent.toLocaleString()
    var fromDateFormatted = fromDate.toLocaleString()
    var toDateFormatted = toDate.toLocaleString()
    var dFormatted = d.toLocaleString()

    if (alertOptions.dateFormat === 'long') {

      var formatter = getFormatter()

      var lang = selectedLANGUAGE.split('-')[0]
      if (alertOptions.customLangCode !== undefined) {
        for (var h = 0; h < Object.keys(alertOptions.customLangCode).length; h++) {
          if (selectedLANGUAGE === Object.keys(alertOptions.customLangCode)[h]) {
            lang = alertOptions.customLangCode[selectedLANGUAGE]
          }
        }
      }
      if (lang === 'om' || lang === 'am') {
        sentDate = toEthiopianCalendar(sentDate)
        fromDateFormatted = toEthiopianCalendar(fromDateFormatted)
        toDateFormatted = toEthiopianCalendar(toDateFormatted)
        dFormatted = toEthiopianCalendar(dFormatted)

      } else {
        sentDate = dayjs(sentDate).locale(lang).format(formatter)
        fromDateFormatted = dayjs(fromDate).locale(lang).format(formatter)
        toDateFormatted = dayjs(toDate).locale(lang).format(formatter)
        dFormatted = dayjs(d).locale(lang).format(formatter)
      }
    }

    const description = info.querySelector('description') ? info.querySelector('description').textContent : '';
    const linkifiedDescription = description.replace(
      /(https?:\/\/[^\s]+)/gi, // Match URLs
      '<a href="$1" target="_blank">$1</a>' // Wrap in anchor tags
    );

    // Read directly, not via t(): a missing key must yield no suffix, and t()
    // returns the key itself when a translation is missing.
    //
    // Two separate keys, because they are different things grammatically:
    // 'Issued by name suffix' is a case ending that belongs to the name itself
    // and is glued to it without a space (Georgian genitive: სააგენტო ->
    // სააგენტოს), while 'Issued by suffix' is a standalone word placed after
    // the name (the postposition მიერ).
    var senderNameSuffix = translations[selectedLANGUAGE]['Issued by name suffix'] || ''
    var senderSuffix = translations[selectedLANGUAGE]['Issued by suffix']
    var issuedBy = [t('Issued by'), linkSender(senderName + senderNameSuffix), senderSuffix, t('at'), dFormatted]
      .filter(function (part) { return part })
      .join(' ')

    let areaBlock = ''

    if (alertOptions.regionsUnderTitle === true && area) {
      areaBlock = `<hr class="popup-divider"><div class="popup-section"><div class="area-name">${area}</div></div>`
    }

    const content = `
        <div class="popup-section"><h4 class="iw-title">${info.querySelector('event').textContent}</h4></div>
        ${areaBlock}
        <hr class="popup-divider">
        <div class="popup-section"><i>${t('Valid from')} <b>${fromDateFormatted}</b> ${t('to')} <b>${toDateFormatted}</b></i>${active_str}</div>
        <hr class="popup-divider">
        <div class="popup-section">${linkifiedDescription}</div>
        <hr class="popup-divider">
        <div class="popup-section"><i>${issuedBy}</i></div>
      `;

    // bind markers to marker and polygon
    var popup = L.popup({
      maxWidth: 350,
      minWidth: 350,
      // Cap the height to what fits in the viewport so Leaflet shows a scrollbar
      // whenever the full warning text would otherwise overflow the screen.
      maxHeight: Math.min(alertOptions.popUpMaxHeight || 500, window.innerHeight - 80),
      autoPan: window.innerWidth > 500,
      autoPanPadding: [2, 2]
    });

    popup.setContent(content)
    marker.bindPopup(popup).addTo(map)
    marker.on('popupopen', function () {
      setTimeout(function () {
        var el = popup._container
        if (el) {
          if (window.innerWidth <= 500) {
            el.classList.add('popup-mobile-center')
            // Move out of transformed parent so position:fixed works
            popup._originalParent = el.parentNode
            popup._originalNextSibling = el.nextSibling
            document.body.appendChild(el)
          } else {
            var w = el.offsetWidth
            var h = el.offsetHeight
            el.style.marginLeft = -(w / 2 + 1) + 'px'
            // Keep the popup's top edge aligned with the icon as the icon size
            // changes. The offset tracks half the icon height + a fixed 7.2px gap:
            //   iconHeight 30 -> 22.2 (unchanged),  iconHeight 38 -> 26.2 (4px higher).
            var topOffset = (alertOptions.iconHeight || 30) / 2 + 7.2
            el.style.marginBottom = -(h - topOffset) + 'px'
          }
        }
      }, 0)
      if (window.innerWidth <= 500) {
        var fp = document.getElementById('filter-panel')
        var ip = document.getElementById('icon-legend-panel')
        var fb = document.getElementById('filter-toggle-btn')
        var ib = document.getElementById('icon-legend-btn')
        popup._savedPanels = {
          filter: fp && fp.style.display !== 'none',
          iconLegend: ip && ip.style.display !== 'none'
        }
        if (fp) fp.style.display = 'none'
        if (ip) ip.style.display = 'none'
        if (fb) fb.classList.remove('btn-active')
        if (ib) ib.classList.remove('btn-active')
      }
    })
    marker.on('popupclose', function () {
      // Restore popup to its original parent if it was moved
      var el = popup._container
      if (el && popup._originalParent) {
        el.classList.remove('popup-mobile-center')
        if (popup._originalNextSibling) {
          popup._originalParent.insertBefore(el, popup._originalNextSibling)
        } else {
          popup._originalParent.appendChild(el)
        }
        popup._originalParent = null
        popup._originalNextSibling = null
      }
      if (window.innerWidth <= 500 && popup._savedPanels) {
        if (popup._savedPanels.filter) {
          var fp = document.getElementById('filter-panel')
          var fb = document.getElementById('filter-toggle-btn')
          if (fp) fp.style.display = 'block'
          if (fb) fb.classList.add('btn-active')
        }
        if (popup._savedPanels.iconLegend) {
          var ip = document.getElementById('icon-legend-panel')
          var ib = document.getElementById('icon-legend-btn')
          if (ip) ip.style.display = 'block'
          if (ib) ib.classList.add('btn-active')
        }
        popup._savedPanels = null
      }
    })
    areapolygon.on('click', function () {
      marker.openPopup()
    })
    markers.push(marker)
  }
  showMarkers(selectedDAY)
  showPolygons(selectedDAY)
  debug(events)
};

const getFormatter = () => {
  if (alertOptions.dateFormatString[selectedLANGUAGE] !== undefined) {
    return alertOptions.dateFormatString[selectedLANGUAGE];
  } else if (alertOptions.dateFormatString['default'] !== undefined) {
    return alertOptions.dateFormatString['default'];
  } else {
    return alertOptions.dateFormatString;
  }
}

// http://www.mathopenref.com/coordpolygonarea2.html
function polygonArea(path) {
  var numPoints = path.length
  var X = []
  var Y = []

  for (var i = 0; i < numPoints; i++) {
    X.push(path[i].lat)
    Y.push(path[i].lng)
  }
  var area = 0 // Accumulates area in the loop
  var j = numPoints - 1 // The last vertex is the 'previous' one to the first
  for (var i = 0; i < numPoints; i++) {
    area = area + (X[j] + X[i]) * (Y[j] - Y[i])
    j = i // j is previous vertex to i
  }
  return Math.abs(area / 2)
}

function coordinatesExist(array, value) {
  var k = 0
  for (var i = 0; i < array.length; i++) {
    if (array[i] === value) {
      k = k + 1
    }
  }
  return k
}

function isMarkerInsidePolygon(point, poly) {
  var polyPoints = poly.getLatLngs();
  var x = point.x, y = point.y;

  var inside = false;
  for (var i = 0, j = polyPoints.length - 1; i < polyPoints.length; j = i++) {
    var xi = polyPoints[i].lat, yi = polyPoints[i].lng;
    var xj = polyPoints[j].lat, yj = polyPoints[j].lng;

    var intersect = ((yi > y) != (yj > y))
      && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
};

// centroid of a non-self-intersecting closed polygon
// https://en.wikipedia.org/wiki/Centroid#Centroid_of_polygon
// https://stackoverflow.com/questions/22796520/finding-the-center-of-leaflet-polygon
function getCentroid2(arr) {

  arr = arr[0]

  var twoTimesSignedArea = 0;
  var cxTimes6SignedArea = 0;
  var cyTimes6SignedArea = 0;

  var length = arr.length

  // var x = function (i) { return arr[i % length][0] };
  // var y = function (i) { return arr[i % length][1] };

  var x = function (i) { return arr[i % length].lat };
  var y = function (i) { return arr[i % length].lng };

  for (var i = 0; i < arr.length; i++) {
    var twoSA = x(i) * y(i + 1) - x(i + 1) * y(i);
    twoTimesSignedArea += twoSA;
    cxTimes6SignedArea += (x(i) + x(i + 1)) * twoSA;
    cyTimes6SignedArea += (y(i) + y(i + 1)) * twoSA;
  }
  var sixSignedArea = 3 * twoTimesSignedArea;
  return [cxTimes6SignedArea / sixSignedArea, cyTimes6SignedArea / sixSignedArea];
}


const initTopRightToolbar = () => {
  const filterBtn = document.getElementById('filter-toggle-btn')
  const iconLegendBtn = document.getElementById('icon-legend-btn')
  const filterPanel = document.getElementById('filter-panel')
  const iconLegendPanel = document.getElementById('icon-legend-panel')

  // Hide icon legend button if showIconLegend is false
  if (!alertOptions.showIconLegend) {
    iconLegendBtn.style.display = 'none'
    iconLegendPanel.style.display = 'none'
  }

  // Mark filter button as active since filter panel is open by default
  if (filterPanel.style.display !== 'none') {
    filterBtn.classList.add('btn-active')
  }

  function togglePanel(panel, btn) {
    const isOpen = panel.style.display !== 'none'
    panel.style.display = isOpen ? 'none' : 'block'
    btn.classList.toggle('btn-active', !isOpen)
  }

  filterBtn.addEventListener('click', function () {
    togglePanel(filterPanel, filterBtn)
  })

  iconLegendBtn.addEventListener('click', function () {
    togglePanel(iconLegendPanel, iconLegendBtn)
  })

  // Close buttons inside panels
  document.querySelectorAll('.panel-close-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var panelId = btn.getAttribute('data-panel')
      var panel = document.getElementById(panelId)
      panel.style.display = 'none'
      // Deactivate the corresponding toolbar button
      if (panelId === 'filter-panel') filterBtn.classList.remove('btn-active')
      if (panelId === 'icon-legend-panel') iconLegendBtn.classList.remove('btn-active')
    })
  })
}

const toEthiopianCalendar = (date) => {
  const time = (dayjs(date).format("hh:mm"))
  date = dayjs(date).locale(lang).format("YYYY/MM/DD").split('/')
  const ethiopianDate = toEthiopian(date)
  const result = ethiopianDate[2] + '/' + ethiopianDate[1] + '/' + ethiopianDate[0] + ', ' + time
  return result
}

function convertUtcToLocal(utcTimeString) {
  // Create a Dayjs object in UTC from the string
  const utcDate = dayjs.utc(utcTimeString, 'YYYYMMDDHHmmss')

  // Get today's date in the specified time zone
  const today = dayjs().tz(alertOptions.timeZone)
  const todayOffset = today.utcOffset() // Today's offset in minutes

  // Convert the given date to local time using dayjs with the specified time zone
  const localDate = utcDate.tz(alertOptions.timeZone)
  const localTimeOffset = localDate.utcOffset() // Local date offset in minutes

  // Adjust the local date time and offset to match today's offset
  const offsetDifference = todayOffset - localTimeOffset
  const adjustedLocalDate = localDate.add(offsetDifference, 'minute')

  let adjustedLocalTimeString

  // Check if dateFormatString is an object with different formats for different languages
  const dateFormat = typeof alertOptions.dateFormatString === 'object'
    ? alertOptions.dateFormatString[selectedLANGUAGE]
    : alertOptions.dateFormatString;

  adjustedLocalTimeString = adjustedLocalDate.format(dateFormat);

  // Get the new UTC offset for the adjusted date in hours and minutes
  const offsetHours = Math.floor(todayOffset / 60)
  const offsetMinutes = todayOffset % 60
  const utcOffset = `UTC${offsetHours >= 0 ? '+' : ''}${offsetHours}:${offsetMinutes.toString().padStart(2, '0')}`

  // Format the final string with the new UTC offset
  const result = alertOptions.hideOffset ? `${adjustedLocalTimeString}` : `${adjustedLocalTimeString} (${utcOffset})`;

  return result
}

function getPolygonLeft(polygon) {
  let coordinates = polygon.getPath().getArray(); // Assuming you're using a library like Google Maps
  let leftmostPoint = coordinates.reduce((left, point) => {
    return point.lng() < left.lng() ? point : left;
  }, coordinates[0]);
  return leftmostPoint;
}