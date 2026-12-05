export class Economy {
    constructor(onUpdate) {
        this.gold = 200;
        this.hp = 100;
        this.maxHp = 100;
        this.onUpdate = onUpdate;
    }

    addGold(amount) {
        this.gold += amount;
        this.onUpdate();
    }

    spendGold(amount) {
        if (this.gold >= amount) {
            this.gold -= amount;
            this.onUpdate();
            return true;
        }
        return false;
    }

    reduceHealth(amount) {
        this.hp = Math.max(0, this.hp - amount);
        this.onUpdate();
        return this.hp;
    }

    getHpPercentage() {
        return (this.hp / this.maxHp) * 100;
    }
}
