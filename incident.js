const JSON5 = require('json5');
const Location = require('./location.js');
const Logger = require('./logger.js');
const fs = require('fs');

class Incident {

    internalId;
    frameTime;
    readDate;
    year;
    month;
    day;
    hour;
    minute;
    second;
    lpn;
    make;
    model;
    submodel;
    category;
    color;
    speed;
    jsonSpeedLimit;
    speedLimit;
    lane;
    cameraId;
    jsonLocationCode;
    locationCode;
    infractionStatus;
    image1Path = null;
    image2Path = null;
    image3Path = null;

    country;
    state;
    confidence;
    modelConfidence;
    categoryConfidence;
    colorConfidence;

    logger;

    constructor() {
        this.logger = Logger.getLogger();
    }

    readJson(json) {
        //this.logger.info("readJson() 1");
        //const json = JSON5.parse(jsonString);
        //this.logger.info("readJson() 2");

        /*console.log("EL JSON");
        console.log(JSON.stringify(json.result));*/
        try {
            fs.writeFileSync("D:/AT/vidar-livink/json.json", JSON.stringify(json), "utf8");
        } catch (err) {
            console.error(err);
        }

        //Read the json metadata
        this.internalId = json.result.ID;
        this.frameTime = json.result.capture.frametime;
        this.year = this.frameTime.substring(0,4);
        this.month = this.frameTime.substring(4,6);
        this.day = this.frameTime.substring(6,8);
        this.hour = this.frameTime.substring(9,11);
        this.minute = this.frameTime.substring(11,13);
        this.second = this.frameTime.substring(13,15);
        //this.logger.info("readJson() 3");

        this.readDate = this.year + "-" + this.month + "-" + this.day +
            " " + this.hour + ":" + this.minute + ":" + this.second;

        this.frameTimeMs = json.result.capture.frametimems;
        const realDate = new Date(parseInt(this.frameTimeMs));
        const realYear = realDate.getFullYear();
        let realMonth = realDate.getMonth()+1;
        let realDay = realDate.getDate();
        let realHour = realDate.getHours();
        let realMinutes = realDate.getMinutes();
        let realSeconds = realDate.getSeconds();

        realMonth = realMonth < 10 ? "0" + realMonth : realMonth;
        realDay = realDay < 10 ? "0" + realDay : realDay;
        realHour = realHour < 10 ? "0" + realHour : realHour;
        realMinutes = realMinutes < 10 ? "0" + realMinutes : realMinutes;
        realSeconds = realSeconds < 10 ? "0" + realSeconds : realSeconds;

        this.realReadDate = realYear + "-" + realMonth + "-" + realDay + " " +
            realHour + ":" + realMinutes + ":" + realSeconds;

        //TODO Hacer permanente
        this.readDate = this.realReadDate;

        this.lpn = json.result.anpr.text;
        this.make = json.result.mmr.make;
        this.model = json.result.mmr.model;
        this.submodel = json.result.mmr.submodel;
        this.category = json.result.mmr.category;
        this.color = json.result.mmr.color;
        this.speed = Math.abs(parseInt(json.result.trigger.speed));
        this.jsonSpeedLimit = Math.abs(parseInt(json.result.trigger.speed_limit));
        this.lane = json.result.zone_name;
        this.cameraId = json.result.cameraid;
        this.jsonLocationCode = json.result.locationCode;
        //this.logger.info("readJson() 4");

        this.infractionStatus = -1; //unknown
        this.locationCode = Location.getLocationCode(this.jsonLocationCode);
        //this.logger.info("getLocationSpeedLimit(" + locationCode + ") from (" + jsonLocationCode + ")");
        this.speedLimit = Location.getLocationSpeedLimit(this.locationCode);
        //this.logger.info("readJson() 5");

        //Temporal
        /*if (this.locationCode == "UT417") {
            this.logger.info("  == UT417: " + this.readDate + " :: " + this.frameTimeMs + " ::" + this.realReadDate);
        }*/

        //this.logger.info("Got " + speedLimit)
        //const speedLimit = jsonSpeedLimit;
        if (this.speedLimit === -1) {
            this.speedLimit = -1; //Not found in the cache
            //TODO send notification
        } else {
            if ((this.speedLimit + 11) > this.speed) {
                console.info("infraccionable");
                this.infractionStatus = 0; //not an infraction
            } else {
                console.error("no infraccionable");
                this.infractionStatus = 1;//infraction
            }
        }

        this.country = this.tryGet(json.result.anpr.country);
        this.state = this.tryGet(json.result.anpr.state);
        this.confidence = this.tryGetInteger(json.result.anpr.confidence);
        this.modelConfidence = this.tryGetInteger(json.result.mmr.model_conf);
        this.categoryConfidence = this.tryGetInteger(json.result.mmr.category_conf);
        this.colorConfidence = this.tryGetInteger(json.result.mmr.color_conf);
    }

    tryGet(value) {
        if (typeof value === "undefined") return null;
        return value;
    }
    tryGetInteger(value) {
        if (typeof value === "undefined") return null;
        try {
            let intValue = parseInt(value);
            return intValue;
        } catch (e) {}
        return null;
    }
}

module.exports = Incident;